<?php
/**
 * Synapse in the post editor: quick AI actions on what is being written.
 *
 * A sidebar in the block editor (`src/editor`) and a button with a panel in the classic
 * one (`src/classic`), both in React. They change the post in the editor only when the
 * person accepts a suggestion, and never save it.
 *
 * @package AxonSynapse
 */

namespace AxonSynapse;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Loads the AI in the editor that is open.
 */
class Editor {

	const HANDLE  = 'axon-synapse-editor';
	const CLASSIC = 'axon-synapse-classic';

	/**
	 * Register hooks.
	 */
	public static function register(): void {
		add_action( 'enqueue_block_editor_assets', array( __CLASS__, 'enqueue' ) );
		// After «Add Media».
		add_action( 'media_buttons', array( __CLASS__, 'classic_button' ), 20 );
	}

	/**
	 * Load the sidebar when editing a post on a connected site.
	 */
	public static function enqueue(): void {
		if ( self::is_available() ) {
			self::load( self::HANDLE, 'editor' );
		}
	}

	/**
	 * Classic editor: the button next to «Add Media», only over the content of a post.
	 *
	 * @param string $editor_id Id of the editor.
	 */
	public static function classic_button( $editor_id ): void {
		if ( 'content' !== $editor_id || ! self::is_available() || get_current_screen()->is_block_editor() ) {
			return;
		}
		if ( ! self::load( self::CLASSIC, 'classic' ) ) {
			return;
		}
		$post = get_post();
		printf(
			'<span id="%s" data-article="%s"></span>',
			esc_attr( self::CLASSIC ),
			esc_attr( $post ? (string) get_post_meta( $post->ID, Post_Hooks::META, true ) : '' )
		);
	}

	/**
	 * Whether this person can use the AI on the post of this screen.
	 */
	private static function is_available(): bool {
		$screen = is_admin() ? get_current_screen() : null;
		return $screen && 'post' === $screen->base && 'post' === $screen->post_type
			&& Rest::can_edit() && Connection::is_connected() && ! Connection::is_revoked();
	}

	/**
	 * Load one of the compiled screens. False if it is not there.
	 *
	 * @param string $handle Script handle.
	 * @param string $name   Name of its files in `build`.
	 */
	private static function load( string $handle, string $name ): bool {
		$asset_file = AXON_SYNAPSE_DIR . "build/$name.asset.php";
		if ( ! file_exists( $asset_file ) ) {
			return false;
		}
		$asset = require $asset_file;

		wp_enqueue_script( $handle, plugins_url( "build/$name.js", AXON_SYNAPSE_FILE ), $asset['dependencies'], $asset['version'], true );
		wp_set_script_translations( $handle, 'axon-synapse' );
		wp_enqueue_style( $handle, plugins_url( "build/$name.css", AXON_SYNAPSE_FILE ), array( 'wp-components' ), $asset['version'] );
		return true;
	}
}
