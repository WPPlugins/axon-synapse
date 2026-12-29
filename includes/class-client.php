<?php
/**
 * HTTP client for Synapse API (`/api/plugin/v1/*`).
 *
 * @package AxonSynapse
 */

namespace AxonSynapse;

use WP_Error;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Server-to-server calls to Synapse.
 */
class Client {

	const TIMEOUT = 15;

	const DEFAULT_URL = 'https://app.axon-synapse.com';

	/**
	 * Synapse address the browser opens (the approval screen and panel links).
	 *
	 * Set with the `AXON_SYNAPSE_APP_URL` constant or environment variable.
	 */
	public static function app_url(): string {
		$url = defined( 'AXON_SYNAPSE_APP_URL' ) ? AXON_SYNAPSE_APP_URL : self::DEFAULT_URL;
		return untrailingslashit( (string) apply_filters( 'axon_synapse_app_url', $url ) );
	}

	/**
	 * Synapse address this server calls (server to server).
	 *
	 * Set with `AXON_SYNAPSE_API_URL`; defaults to the app address. They differ when
	 * WordPress runs in Docker and reaches Synapse through `host.docker.internal`.
	 */
	public static function api_url(): string {
		$url = defined( 'AXON_SYNAPSE_API_URL' ) ? AXON_SYNAPSE_API_URL : self::app_url();
		return untrailingslashit( (string) apply_filters( 'axon_synapse_api_url', $url ) );
	}

	/**
	 * Exchange a one-time approval code + PKCE verifier for a site key.
	 *
	 * @param string $code One-time approval code from Synapse.
	 * @param string $code_verifier PKCE verifier kept on this server.
	 * @param string $site_url This WordPress home address.
	 * @return array|WP_Error Decoded JSON body or WP_Error.
	 */
	public static function exchange_token( string $code, string $code_verifier, string $site_url ) {
		return self::request(
			'POST',
			'/api/plugin/v1/token',
			array(
				'code'          => $code,
				'code_verifier' => $code_verifier,
				'site_url'      => $site_url,
			),
			null
		);
	}

	/**
	 * Fetch site metadata for the connected key.
	 *
	 * @param string $token Synapse site key.
	 * @return array|WP_Error
	 */
	public static function me( string $token ) {
		return self::request( 'GET', '/api/plugin/v1/me', null, $token );
	}

	/**
	 * Revoke the connected key in Synapse.
	 *
	 * @param string $token Synapse site key.
	 * @return array|WP_Error
	 */
	public static function disconnect( string $token ) {
		return self::request( 'DELETE', '/api/plugin/v1/connection', null, $token );
	}

	/**
	 * Tell Synapse what happened to one of its drafts (published or trashed).
	 *
	 * @param string     $token Synapse site key.
	 * @param string     $code  Public code of the article (post meta).
	 * @param string     $event Either "published" or "trashed".
	 * @param array|null $body  Optional JSON body (the URL when published).
	 * @return array|WP_Error
	 */
	public static function article_event( string $token, string $code, string $event, $body = null ) {
		return self::request( 'POST', '/api/plugin/v1/articles/' . rawurlencode( $code ) . '/' . $event, $body, $token );
	}

	/**
	 * Data for the dashboard widget.
	 *
	 * @param string $token Synapse site key.
	 * @return array|WP_Error
	 */
	public static function summary( string $token ) {
		return self::request( 'GET', '/api/plugin/v1/summary', null, $token );
	}

	/**
	 * HTTP status of a failed request, or 0 when Synapse could not be reached.
	 *
	 * @param WP_Error $error Error returned by request().
	 */
	public static function status_of( WP_Error $error ): int {
		$data = $error->get_error_data();
		return is_array( $data ) && isset( $data['status'] ) ? (int) $data['status'] : 0;
	}

	/**
	 * Perform a server-to-server request to Synapse.
	 *
	 * @param string      $method HTTP method.
	 * @param string      $path API path under the Synapse address.
	 * @param array|null  $body Optional JSON body.
	 * @param string|null $token Optional Bearer token (omitted on /token).
	 * @return array|WP_Error
	 */
	public static function request( string $method, string $path, $body = null, $token = null ) {
		$headers = array(
			'Accept'                   => 'application/json',
			'X-Synapse-Plugin-Version' => defined( 'AXON_SYNAPSE_VERSION' ) ? AXON_SYNAPSE_VERSION : '0.1.0',
		);

		$user = wp_get_current_user();
		if ( $user && $user->exists() && ! empty( $user->user_login ) ) {
			$headers['X-Synapse-WP-User'] = (string) $user->user_login;
		}

		if ( null !== $token && '' !== $token ) {
			$headers['Authorization'] = 'Bearer ' . $token;
		}

		$args = array(
			'method'  => $method,
			'timeout' => self::TIMEOUT,
			'headers' => $headers,
		);

		if ( null !== $body ) {
			$args['headers']['Content-Type'] = 'application/json';
			$args['body']                    = wp_json_encode( $body );
		}

		$response = wp_remote_request( self::api_url() . $path, $args );
		if ( is_wp_error( $response ) ) {
			return $response;
		}

		$status   = (int) wp_remote_retrieve_response_code( $response );
		$raw_body = (string) wp_remote_retrieve_body( $response );
		$decoded  = '' !== $raw_body ? json_decode( $raw_body, true ) : array();
		if ( ! is_array( $decoded ) ) {
			$decoded = array();
		}

		if ( $status >= 200 && $status < 300 ) {
			return $decoded;
		}

		$detail = isset( $decoded['detail'] ) && is_string( $decoded['detail'] )
			? $decoded['detail']
			: __( 'Synapse returned an unexpected error.', 'axon-synapse' );

		return new WP_Error(
			$detail,
			$detail,
			array( 'status' => $status )
		);
	}
}
