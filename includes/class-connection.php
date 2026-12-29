<?php
/**
 * Connection lifecycle: PKCE start, single-use exchange, encrypted storage and disconnect.
 *
 * @package AxonSynapse
 */

namespace AxonSynapse;

use WP_Error;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Connection state stored in this WordPress.
 */
class Connection {

	const OPTION_NAME  = 'axon_synapse_connection';
	const REVOKED_OPT  = 'axon_synapse_revoked';
	const PENDING_OPT  = 'axon_synapse_revoke_failed';
	const STATE_PREFIX = 'axon_synapse_state_';
	const STATE_TTL    = 600;

	/**
	 * Build the Synapse approval URL and persist PKCE verifier + state for 10 minutes.
	 *
	 * @return array{url:string}|WP_Error
	 */
	public static function start() {
		$state     = self::base64url( random_bytes( 24 ) );
		$verifier  = self::base64url( random_bytes( 32 ) );
		$challenge = self::base64url( hash( 'sha256', $verifier, true ) );

		$stored = set_transient(
			self::state_key( $state ),
			array(
				'verifier'   => $verifier,
				'user_id'    => get_current_user_id(),
				'created_at' => time(),
			),
			self::STATE_TTL
		);

		if ( ! $stored ) {
			return new WP_Error(
				'synapse_state_failed',
				__( 'Could not start the connection with Synapse.', 'axon-synapse' )
			);
		}

		$query = array(
			'site_url'       => untrailingslashit( home_url() ),
			'return_url'     => admin_url( 'options-general.php?page=axon-synapse' ),
			'state'          => $state,
			'code_challenge' => $challenge,
		);

		$url = Client::app_url() . '/conectar-wordpress?' . http_build_query( $query, '', '&', PHP_QUERY_RFC3986 );

		return array( 'url' => $url );
	}

	/**
	 * Consume the single-use state and exchange the code for a site key.
	 *
	 * @param string $code One-time approval code from Synapse.
	 * @param string $state OAuth-like state.
	 * @return true|WP_Error
	 */
	public static function finish( string $code, string $state ) {
		if ( '' === $code || '' === $state ) {
			return new WP_Error(
				'synapse_missing_params',
				__( 'The connection response is incomplete.', 'axon-synapse' )
			);
		}

		$key   = self::state_key( $state );
		$saved = get_transient( $key );
		// Consume immediately so a state cannot be replayed.
		delete_transient( $key );

		if ( ! is_array( $saved ) || empty( $saved['verifier'] ) ) {
			return new WP_Error(
				'synapse_invalid_state',
				__( 'The connection request has expired or is invalid. Please try again.', 'axon-synapse' )
			);
		}

		// Only the administrator who started the connection can finish it.
		if ( (int) ( $saved['user_id'] ?? 0 ) !== get_current_user_id() ) {
			return new WP_Error(
				'synapse_other_user',
				__( 'This connection was started by another user. Start it again from this account.', 'axon-synapse' )
			);
		}

		$result = Client::exchange_token(
			$code,
			(string) $saved['verifier'],
			untrailingslashit( home_url() )
		);

		if ( is_wp_error( $result ) ) {
			return $result;
		}

		if ( empty( $result['token'] ) || ! is_string( $result['token'] ) || empty( $result['site'] ) || ! is_array( $result['site'] ) ) {
			return new WP_Error(
				'synapse_invalid_response',
				__( 'Synapse returned an invalid connection response.', 'axon-synapse' )
			);
		}

		$site = array(
			'slug' => isset( $result['site']['slug'] ) ? sanitize_text_field( (string) $result['site']['slug'] ) : '',
			'name' => isset( $result['site']['name'] ) ? sanitize_text_field( (string) $result['site']['name'] ) : '',
		);

		$encrypted = self::encrypt( $result['token'] );
		$payload   = array(
			'token'        => $encrypted['value'],
			'enc'          => $encrypted['enc'],
			'site'         => $site,
			'connected_at' => gmdate( 'c' ),
		);

		// Recreate so autoload is guaranteed to be 'no'.
		delete_option( self::OPTION_NAME );
		add_option( self::OPTION_NAME, $payload, '', 'no' );
		delete_option( self::REVOKED_OPT );
		delete_option( self::PENDING_OPT );
		self::forget_cached();

		return true;
	}

	/**
	 * Revoke the key in Synapse (if present) and remove local state.
	 *
	 * Whoever wants to leave, leaves: the local key is always deleted. If Synapse
	 * could not be told (network down, server error), the key may still be active
	 * there, so a warning is kept for the admin screen until the next connection.
	 *
	 * @return true|WP_Error
	 */
	public static function disconnect() {
		$token = self::token();
		$site  = self::site();
		if ( null !== $token ) {
			$result = Client::disconnect( $token );
			if ( is_wp_error( $result ) && ! self::already_revoked( $result ) ) {
				delete_option( self::PENDING_OPT );
				add_option(
					self::PENDING_OPT,
					array(
						'site'   => $site,
						'failed' => gmdate( 'c' ),
					),
					'',
					'no'
				);
			}
		}

		delete_option( self::OPTION_NAME );
		delete_option( self::REVOKED_OPT );
		self::forget_cached();

		return true;
	}

	/**
	 * Forget what was cached from the previous connection (dashboard and updates).
	 */
	private static function forget_cached(): void {
		delete_transient( 'axon_synapse_summary' );
		delete_transient( 'axon_synapse_update' );
	}

	/**
	 * The key could not be revoked in Synapse on the last disconnect.
	 *
	 * @return array{site:?array,failed:string}|null
	 */
	public static function revoke_failed() {
		$data = get_option( self::PENDING_OPT );
		return is_array( $data ) ? $data : null;
	}

	/**
	 * Forget the revoke warning (the admin dismissed it or connected again).
	 */
	public static function clear_revoke_failed(): void {
		delete_option( self::PENDING_OPT );
	}

	/**
	 * Synapse answered that the key no longer exists or was already revoked.
	 *
	 * @param WP_Error $error Error returned by the client.
	 */
	private static function already_revoked( WP_Error $error ): bool {
		$data = $error->get_error_data();
		return is_array( $data ) && isset( $data['status'] ) && 401 === (int) $data['status'];
	}

	/**
	 * Whether a connection is currently stored.
	 */
	public static function is_connected(): bool {
		$data = get_option( self::OPTION_NAME );
		return is_array( $data ) && ! empty( $data['token'] ) && ! empty( $data['site'] );
	}

	/**
	 * Whether Synapse marked the stored key as revoked.
	 */
	public static function is_revoked(): bool {
		return (bool) get_option( self::REVOKED_OPT, false );
	}

	/**
	 * Mark the connection as revoked so the admin screen asks to reconnect.
	 *
	 * @param bool $revoked Whether Synapse revoked the key.
	 */
	public static function mark_revoked( bool $revoked ): void {
		if ( $revoked ) {
			delete_option( self::REVOKED_OPT );
			add_option( self::REVOKED_OPT, '1', '', 'no' );
		} else {
			delete_option( self::REVOKED_OPT );
		}
	}

	/**
	 * Connected site metadata (slug and name) or null.
	 *
	 * @return array{slug:string,name:string}|null
	 */
	public static function site() {
		$data = get_option( self::OPTION_NAME );
		if ( ! is_array( $data ) || empty( $data['site'] ) || ! is_array( $data['site'] ) ) {
			return null;
		}
		return array(
			'slug' => isset( $data['site']['slug'] ) ? (string) $data['site']['slug'] : '',
			'name' => isset( $data['site']['name'] ) ? (string) $data['site']['name'] : '',
		);
	}

	/**
	 * Decrypted Synapse key for server-side PHP requests only. Never expose via REST or HTML.
	 *
	 * @return string|null
	 */
	public static function token() {
		$data = get_option( self::OPTION_NAME );
		if ( ! is_array( $data ) || empty( $data['token'] ) || ! is_string( $data['token'] ) ) {
			return null;
		}
		$enc = isset( $data['enc'] ) ? (string) $data['enc'] : 'none';
		return self::decrypt( $data['token'], $enc );
	}

	/**
	 * Public status safe for REST responses and the browser. Never contains the key.
	 *
	 * @return array{connected:bool,site:?array,revoked:bool,revoke_failed:bool}
	 */
	public static function status(): array {
		return array(
			'connected'     => self::is_connected(),
			'site'          => self::site(),
			'revoked'       => self::is_revoked(),
			'revoke_failed' => null !== self::revoke_failed(),
		);
	}

	/**
	 * Transient key for an OAuth state.
	 *
	 * @param string $state OAuth-like state.
	 */
	private static function state_key( string $state ): string {
		return self::STATE_PREFIX . hash( 'sha256', $state );
	}

	/**
	 * Base64url encoding without padding (RFC 4648).
	 *
	 * @param string $bytes Raw bytes.
	 */
	private static function base64url( string $bytes ): string {
		return rtrim( strtr( base64_encode( $bytes ), '+/', '-_' ), '=' ); // phpcs:ignore WordPress.PHP.DiscouragedPHPFunctions.obfuscation_base64_encode -- base64url for PKCE and storing the encrypted key, not obfuscation.
	}

	/**
	 * Derive a 32-byte key from WordPress auth salt.
	 */
	private static function cipher_key(): string {
		return hash( 'sha256', wp_salt( 'auth' ) . '|axon-synapse-plugin', true );
	}

	/**
	 * Encrypt a secret using libsodium when available.
	 *
	 * @param string $plain Secret in clear.
	 * @return array{value:string,enc:string}
	 */
	private static function encrypt( string $plain ): array {
		if ( function_exists( 'sodium_crypto_secretbox' ) ) {
			$nonce  = random_bytes( SODIUM_CRYPTO_SECRETBOX_NONCEBYTES );
			$cipher = sodium_crypto_secretbox( $plain, $nonce, self::cipher_key() );
			return array(
				'value' => base64_encode( $nonce . $cipher ), // phpcs:ignore WordPress.PHP.DiscouragedPHPFunctions.obfuscation_base64_encode -- base64url for PKCE and storing the encrypted key, not obfuscation.
				'enc'   => 'sodium',
			);
		}
		return array(
			'value' => base64_encode( $plain ), // phpcs:ignore WordPress.PHP.DiscouragedPHPFunctions.obfuscation_base64_encode -- base64url for PKCE and storing the encrypted key, not obfuscation.
			'enc'   => 'b64',
		);
	}

	/**
	 * Decrypt a stored secret.
	 *
	 * @param string $stored Stored value (base64).
	 * @param string $enc Storage format: sodium, b64 or none.
	 * @return string|null
	 */
	private static function decrypt( string $stored, string $enc ) {
		$raw = base64_decode( $stored, true ); // phpcs:ignore WordPress.PHP.DiscouragedPHPFunctions.obfuscation_base64_decode -- reads the encrypted key stored above.
		if ( false === $raw ) {
			return null;
		}
		if ( 'sodium' === $enc ) {
			if ( ! function_exists( 'sodium_crypto_secretbox_open' ) ) {
				return null;
			}
			$nonce_len = SODIUM_CRYPTO_SECRETBOX_NONCEBYTES;
			if ( strlen( $raw ) <= $nonce_len ) {
				return null;
			}
			$nonce  = substr( $raw, 0, $nonce_len );
			$cipher = substr( $raw, $nonce_len );
			$plain  = sodium_crypto_secretbox_open( $cipher, $nonce, self::cipher_key() );
			return false === $plain ? null : $plain;
		}
		return $raw;
	}
}
