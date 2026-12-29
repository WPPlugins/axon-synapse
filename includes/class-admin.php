<?php
/**
 * Admin settings screen: Settings -> Synapse (`options-general.php?page=axon-synapse`).
 *
 * @package AxonSynapse
 */

namespace AxonSynapse;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Settings → Synapse screen and its admin-post handlers.
 */
class Admin {

	const PAGE_SLUG     = 'axon-synapse';
	const NOTICE_PREFIX = 'axon_synapse_notice_';

	/**
	 * Register the Settings -> Synapse page.
	 */
	public static function register_menu(): void {
		$hook = add_options_page(
			__( 'Synapse', 'axon-synapse' ),
			__( 'Synapse', 'axon-synapse' ),
			'edit_posts',
			self::PAGE_SLUG,
			array( __CLASS__, 'render_page' )
		);

		if ( $hook ) {
			add_action( 'load-' . $hook, array( __CLASS__, 'handle_callback' ) );
		}
	}

	/**
	 * Handle the OAuth-like redirect back from Synapse with `code` and `state`.
	 */
	public static function handle_callback(): void {
		if ( ! isset( $_GET['code'], $_GET['state'] ) ) { // phpcs:ignore WordPress.Security.NonceVerification.Recommended
			return;
		}

		if ( ! current_user_can( 'manage_options' ) ) {
			return;
		}

		$code  = sanitize_text_field( wp_unslash( $_GET['code'] ) ); // phpcs:ignore WordPress.Security.NonceVerification.Recommended
		$state = sanitize_text_field( wp_unslash( $_GET['state'] ) ); // phpcs:ignore WordPress.Security.NonceVerification.Recommended

		$result = Connection::finish( $code, $state );
		if ( is_wp_error( $result ) ) {
			self::set_notice( 'error', $result->get_error_message() );
		} else {
			self::set_notice( 'success', __( 'Connected to Synapse.', 'axon-synapse' ) );
		}

		wp_safe_redirect( admin_url( 'options-general.php?page=' . self::PAGE_SLUG ) );
		exit;
	}

	/**
	 * Start connection via admin-post.php (redirects to Synapse).
	 */
	public static function handle_connect(): void {
		if ( ! current_user_can( 'manage_options' ) ) {
			wp_die( esc_html__( 'You do not have permission to connect Synapse.', 'axon-synapse' ), 403 );
		}
		check_admin_referer( 'axon_synapse_connect' );

		$result = Connection::start();
		if ( is_wp_error( $result ) ) {
			self::set_notice( 'error', $result->get_error_message() );
			wp_safe_redirect( admin_url( 'options-general.php?page=' . self::PAGE_SLUG ) );
			exit;
		}

		// Redirect to the configured Synapse host (external to wp-admin).
		wp_redirect( $result['url'] ); // phpcs:ignore WordPress.Security.SafeRedirect.wp_redirect_wp_redirect
		exit;
	}

	/**
	 * Disconnect via admin-post.php.
	 */
	public static function handle_disconnect(): void {
		if ( ! current_user_can( 'manage_options' ) ) {
			wp_die( esc_html__( 'You do not have permission to disconnect Synapse.', 'axon-synapse' ), 403 );
		}
		check_admin_referer( 'axon_synapse_disconnect' );

		Connection::disconnect();
		if ( null === Connection::revoke_failed() ) {
			self::set_notice( 'success', __( 'Disconnected from Synapse.', 'axon-synapse' ) );
		}
		wp_safe_redirect( admin_url( 'options-general.php?page=' . self::PAGE_SLUG ) );
		exit;
	}

	/**
	 * Hide the "could not revoke in Synapse" warning via admin-post.php.
	 */
	public static function handle_dismiss_revoke(): void {
		if ( ! current_user_can( 'manage_options' ) ) {
			wp_die( esc_html__( 'You do not have permission to change Synapse settings.', 'axon-synapse' ), 403 );
		}
		check_admin_referer( 'axon_synapse_dismiss_revoke' );

		Connection::clear_revoke_failed();
		wp_safe_redirect( admin_url( 'options-general.php?page=' . self::PAGE_SLUG ) );
		exit;
	}

	/**
	 * Warning shown while the last disconnect could not revoke the key in Synapse.
	 *
	 * @param bool $can_manage Whether the user can manage options.
	 */
	private static function render_revoke_failed( bool $can_manage ): void {
		$pending = Connection::revoke_failed();
		if ( null === $pending ) {
			return;
		}
		$slug  = isset( $pending['site']['slug'] ) ? (string) $pending['site']['slug'] : '';
		$panel = Client::app_url() . ( '' !== $slug ? '/' . rawurlencode( $slug ) . '/ajustes/conexiones' : '/ajustes/conexiones' );
		?>
		<div class="notice notice-warning">
			<p>
				<?php esc_html_e( 'This site was disconnected, but Synapse could not be reached to cancel its key. The key may still work until you revoke it in Synapse.', 'axon-synapse' ); ?>
			</p>
			<p>
				<a href="<?php echo esc_url( $panel ); ?>" target="_blank" rel="noopener noreferrer">
					<?php esc_html_e( 'Revoke it in Synapse: Settings → Connections', 'axon-synapse' ); ?>
				</a>
			</p>
			<?php if ( $can_manage ) : ?>
				<form method="post" action="<?php echo esc_url( admin_url( 'admin-post.php' ) ); ?>">
					<input type="hidden" name="action" value="axon_synapse_dismiss_revoke" />
					<?php wp_nonce_field( 'axon_synapse_dismiss_revoke' ); ?>
					<?php submit_button( __( 'I have revoked it', 'axon-synapse' ), 'secondary small', 'submit', false ); ?>
				</form>
			<?php endif; ?>
		</div>
		<?php
	}

	/**
	 * Render Settings -> Synapse.
	 */
	public static function render_page(): void {
		if ( ! current_user_can( 'edit_posts' ) ) {
			return;
		}

		$notice  = self::pop_notice();
		$site    = Connection::site();
		$revoked = false;

		if ( Connection::is_connected() ) {
			$token = Connection::token();
			if ( null !== $token ) {
				$me = Client::me( $token );
				if ( is_wp_error( $me ) ) {
					$data = $me->get_error_data();
					if ( is_array( $data ) && isset( $data['status'] ) && 401 === (int) $data['status'] ) {
						$revoked = true;
						Connection::mark_revoked( true );
					}
				} else {
					Connection::mark_revoked( false );
					if ( isset( $me['site'] ) && is_array( $me['site'] ) ) {
						$site = array(
							'slug' => isset( $me['site']['slug'] ) ? (string) $me['site']['slug'] : ( $site['slug'] ?? '' ),
							'name' => isset( $me['site']['name'] ) ? (string) $me['site']['name'] : ( $site['name'] ?? '' ),
						);
					}
				}
			}
		}

		$can_manage = current_user_can( 'manage_options' );
		?>
		<div class="wrap">
			<h1><?php esc_html_e( 'Synapse', 'axon-synapse' ); ?></h1>

			<?php if ( $notice ) : ?>
				<div class="notice notice-<?php echo 'error' === $notice['type'] ? 'error' : 'success'; ?> is-dismissible">
					<p><?php echo esc_html( $notice['message'] ); ?></p>
				</div>
			<?php endif; ?>

			<?php self::render_revoke_failed( $can_manage ); ?>

			<?php if ( Connection::is_connected() && $site && ! $revoked ) : ?>
				<p>
					<?php
					printf(
						/* translators: %s: site name in Synapse. */
						esc_html__( 'Connected to %s', 'axon-synapse' ),
						esc_html( $site['name'] ? $site['name'] : $site['slug'] )
					);
					?>
				</p>
				<?php if ( $can_manage ) : ?>
					<form method="post" action="<?php echo esc_url( admin_url( 'admin-post.php' ) ); ?>">
						<input type="hidden" name="action" value="axon_synapse_disconnect" />
						<?php wp_nonce_field( 'axon_synapse_disconnect' ); ?>
						<?php submit_button( __( 'Disconnect', 'axon-synapse' ), 'secondary' ); ?>
					</form>
				<?php endif; ?>
			<?php elseif ( $revoked ) : ?>
				<div class="notice notice-warning inline">
					<p><?php esc_html_e( 'The connection was revoked in Synapse. Connect again to continue.', 'axon-synapse' ); ?></p>
				</div>
				<?php if ( $can_manage ) : ?>
					<form method="post" action="<?php echo esc_url( admin_url( 'admin-post.php' ) ); ?>">
						<input type="hidden" name="action" value="axon_synapse_connect" />
						<?php wp_nonce_field( 'axon_synapse_connect' ); ?>
						<?php submit_button( __( 'Connect with Synapse', 'axon-synapse' ), 'primary' ); ?>
					</form>
				<?php endif; ?>
			<?php else : ?>
				<p><?php esc_html_e( 'Connect this WordPress site to your AxonSynapse account.', 'axon-synapse' ); ?></p>
				<?php if ( $can_manage ) : ?>
					<form method="post" action="<?php echo esc_url( admin_url( 'admin-post.php' ) ); ?>">
						<input type="hidden" name="action" value="axon_synapse_connect" />
						<?php wp_nonce_field( 'axon_synapse_connect' ); ?>
						<?php submit_button( __( 'Connect with Synapse', 'axon-synapse' ), 'primary' ); ?>
					</form>
				<?php else : ?>
					<p><?php esc_html_e( 'Ask an administrator to connect this site to Synapse.', 'axon-synapse' ); ?></p>
				<?php endif; ?>
			<?php endif; ?>
		</div>
		<?php
	}

	/**
	 * Store a short-lived admin notice for the current user.
	 *
	 * @param string $type Notice type: success or error.
	 * @param string $message Notice text.
	 */
	private static function set_notice( string $type, string $message ): void {
		set_transient(
			self::NOTICE_PREFIX . get_current_user_id(),
			array(
				'type'    => $type,
				'message' => $message,
			),
			60
		);
	}

	/**
	 * Read and delete the current user's flash notice.
	 *
	 * @return array{type:string,message:string}|null
	 */
	private static function pop_notice() {
		$key    = self::NOTICE_PREFIX . get_current_user_id();
		$notice = get_transient( $key );
		delete_transient( $key );
		return is_array( $notice ) && isset( $notice['type'], $notice['message'] ) ? $notice : null;
	}
}
