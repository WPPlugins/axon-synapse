<?php
/**
 * Topic queue inside WordPress (menu "Synapse"): what Synapse will write next, with
 * discard, vetoes, proposed topics and suggestions. The React app only talks to
 * `/wp-json/synapse/v1` (class-rest.php); the Synapse key never reaches the browser.
 *
 * The same script asks on the Posts screen what to do with the topic of a Synapse
 * draft that has just been moved to the trash.
 *
 * @package AxonSynapse
 */

namespace AxonSynapse;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Copilot screen.
 */
class Copilot {

	const PAGE   = 'axon-synapse-copilot';
	const HANDLE = 'axon-synapse-copilot';

	/**
	 * Register the menu and the scripts.
	 */
	public static function register(): void {
		add_action( 'admin_menu', array( __CLASS__, 'register_menu' ) );
		add_action( 'admin_enqueue_scripts', array( __CLASS__, 'enqueue' ) );
	}

	/**
	 * Own menu entry, below Comments.
	 */
	public static function register_menu(): void {
		add_menu_page(
			__( 'Synapse', 'axon-synapse' ),
			__( 'Synapse', 'axon-synapse' ),
			'edit_posts',
			self::PAGE,
			array( __CLASS__, 'render' ),
			self::menu_icon(),
			26
		);
	}

	/**
	 * Synapse mark (the panel's favicon.svg) as a data URI. WordPress only recolours
	 * menu icons that come as base64 and take their colour from `fill`.
	 */
	private static function menu_icon(): string {
		$svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="2 2 20 20" fill="#a7aaad">'
			. '<path d="M6,9A3,3,0,1,1,9,6,3,3,0,0,1,6,9ZM6,5A1,1,0,1,0,7,6,1,1,0,0,0,6,5Z"/>'
			. '<path d="M12,15a3,3,0,1,1,3-3A3,3,0,0,1,12,15Zm0-4a1,1,0,1,0,1,1A1,1,0,0,0,12,11Z"/>'
			. '<path d="M18,9a3,3,0,1,1,3-3A3,3,0,0,1,18,9Zm0-4a1,1,0,1,0,1,1A1,1,0,0,0,18,5Z"/>'
			. '<path d="M18,21a3,3,0,1,1,3-3A3,3,0,0,1,18,21Zm0-4a1,1,0,1,0,1,1A1,1,0,0,0,18,17Z"/>'
			. '<path d="M6,21a3,3,0,1,1,3-3A3,3,0,0,1,6,21Zm0-4a1,1,0,1,0,1,1A1,1,0,0,0,6,17Z"/>'
			. '<rect height="4.83" transform="translate(-3.73 9) rotate(-45)" width="2" x="8" y="6.59"/>'
			. '<rect height="2" transform="translate(-1.97 13.24) rotate(-45)" width="4.83" x="12.59" y="8"/>'
			. '<rect height="2" transform="translate(-7.97 10.76) rotate(-45)" width="4.83" x="6.59" y="14"/>'
			. '<rect height="4.83" transform="translate(-6.21 15) rotate(-45)" width="2" x="14" y="12.59"/>'
			. '</svg>';
		return 'data:image/svg+xml;base64,' . base64_encode( $svg ); // phpcs:ignore WordPress.PHP.DiscouragedPHPFunctions.obfuscation_base64_encode -- Data URI of an image.
	}

	/**
	 * Container of the React app.
	 */
	public static function render(): void {
		?>
		<div class="wrap">
			<h1><?php esc_html_e( 'Synapse', 'axon-synapse' ); ?></h1>
			<div id="<?php echo esc_attr( self::PAGE ); ?>">
				<noscript><?php esc_html_e( 'This screen needs JavaScript.', 'axon-synapse' ); ?></noscript>
			</div>
		</div>
		<?php
	}

	/**
	 * Load the app on its screen, and on Posts right after trashing a Synapse draft.
	 *
	 * @param string $hook Admin page hook.
	 */
	public static function enqueue( $hook ): void {
		$trashed = array();
		if ( 'edit.php' === $hook ) {
			$trashed = self::can_ask() ? Post_Hooks::take_trashed() : array();
			if ( ! $trashed ) {
				return;
			}
		} elseif ( 'toplevel_page_' . self::PAGE !== $hook ) {
			return;
		}

		$asset_file = AXON_SYNAPSE_DIR . 'build/copilot.asset.php';
		if ( ! file_exists( $asset_file ) ) {
			return;
		}
		$asset = require $asset_file;

		wp_enqueue_script( self::HANDLE, plugins_url( 'build/copilot.js', AXON_SYNAPSE_FILE ), $asset['dependencies'], $asset['version'], true );
		wp_set_script_translations( self::HANDLE, 'axon-synapse' );
		wp_enqueue_style( self::HANDLE, plugins_url( 'build/copilot.css', AXON_SYNAPSE_FILE ), array( 'wp-components' ), $asset['version'] );
		wp_add_inline_script( self::HANDLE, 'window.axonSynapse = ' . wp_json_encode( self::data( $trashed ) ) . ';', 'before' );
	}

	/**
	 * Whether the user may decide what happens with a topic here.
	 */
	private static function can_ask(): bool {
		return Rest::can_decide() && Connection::is_connected() && ! Connection::is_revoked();
	}

	/**
	 * What the app needs to start. Never the key.
	 *
	 * @param array $trashed Topics of the drafts just trashed.
	 */
	private static function data( array $trashed ): array {
		return array(
			'connected'  => Connection::is_connected() && ! Connection::is_revoked(),
			'canDecide'  => Rest::can_decide(),
			'connectUrl' => admin_url( 'options-general.php?page=' . Admin::PAGE_SLUG ),
			'draftsUrl'  => admin_url( 'edit.php?synapse=1' ),
			'trashed'    => $trashed,
		);
	}
}
