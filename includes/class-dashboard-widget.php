<?php
/**
 * Synapse summary on the WordPress Dashboard: next articles, drafts waiting,
 * clicks of the last 28 days and connection warnings. Without data it says so;
 * it never shows made-up figures.
 *
 * @package AxonSynapse
 */

namespace AxonSynapse;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Dashboard widget.
 */
class Dashboard_Widget {

	const ID    = 'axon_synapse_summary';
	const CACHE = 'axon_synapse_summary';
	const TTL   = 10 * MINUTE_IN_SECONDS;

	/**
	 * Register the widget hook.
	 */
	public static function register(): void {
		add_action( 'wp_dashboard_setup', array( __CLASS__, 'add' ) );
	}

	/**
	 * Add the widget for users who can edit posts.
	 */
	public static function add(): void {
		if ( ! current_user_can( 'edit_posts' ) ) {
			return;
		}
		wp_add_dashboard_widget( self::ID, __( 'Synapse', 'axon-synapse' ), array( __CLASS__, 'render' ) );
	}

	/**
	 * Summary from Synapse, cached a few minutes.
	 *
	 * @return array|\WP_Error|null Null when the site is not connected.
	 */
	private static function data() {
		$token = Connection::token();
		if ( null === $token || ! Connection::is_connected() || Connection::is_revoked() ) {
			return null;
		}
		$cached = get_transient( self::CACHE );
		if ( is_array( $cached ) ) {
			return $cached;
		}
		$data = Client::summary( $token );
		if ( is_wp_error( $data ) ) {
			if ( 401 === Client::status_of( $data ) ) {
				Connection::mark_revoked( true );
			}
			return $data;
		}
		set_transient( self::CACHE, $data, self::TTL );
		return $data;
	}

	/**
	 * Print the widget.
	 */
	public static function render(): void {
		$data = self::data();
		if ( null === $data ) {
			printf(
				'<p>%s <a href="%s">%s</a></p>',
				esc_html__( 'This site is not connected to Synapse.', 'axon-synapse' ),
				esc_url( admin_url( 'options-general.php?page=axon-synapse' ) ),
				esc_html__( 'Connect it', 'axon-synapse' )
			);
			return;
		}
		if ( is_wp_error( $data ) ) {
			echo '<p>' . esc_html__( 'Synapse could not be reached. Try again in a few minutes.', 'axon-synapse' ) . '</p>';
			return;
		}

		$links    = isset( $data['links'] ) && is_array( $data['links'] ) ? $data['links'] : array();
		$drafts   = isset( $data['drafts'] ) && is_array( $data['drafts'] ) ? $data['drafts'] : array();
		$upcoming = isset( $data['upcoming'] ) && is_array( $data['upcoming'] ) ? $data['upcoming'] : array();
		$warnings = isset( $data['warnings'] ) && is_array( $data['warnings'] ) ? $data['warnings'] : array();
		$clicks   = isset( $data['clicks_28d'] ) && is_numeric( $data['clicks_28d'] ) ? (int) $data['clicks_28d'] : null;

		if ( $warnings ) {
			printf(
				'<div class="notice notice-warning inline"><p>%s <a href="%s" target="_blank" rel="noopener noreferrer">%s</a></p></div>',
				esc_html__( 'A Synapse connection needs attention.', 'axon-synapse' ),
				esc_url( $links['connections'] ?? '' ),
				esc_html__( 'Check it in Synapse', 'axon-synapse' )
			);
		}

		echo '<h3>' . esc_html__( 'Search clicks, last 28 days', 'axon-synapse' ) . '</h3>';
		if ( null === $clicks ) {
			echo '<p>' . esc_html__( 'No data yet', 'axon-synapse' ) . '</p>';
		} else {
			/* translators: %s: number of clicks. */
			echo '<p>' . esc_html( sprintf( _n( '%s click', '%s clicks', $clicks, 'axon-synapse' ), number_format_i18n( $clicks ) ) ) . '</p>';
		}

		echo '<h3>' . esc_html__( 'Drafts waiting in WordPress', 'axon-synapse' ) . '</h3>';
		printf(
			'<p><a href="%s">%s</a></p>',
			esc_url( admin_url( 'edit.php?synapse=1' ) ),
			esc_html( sprintf( '%d / %d', (int) ( $drafts['count'] ?? 0 ), (int) ( $drafts['max'] ?? 0 ) ) )
		);
		$items = isset( $drafts['items'] ) && is_array( $drafts['items'] ) ? $drafts['items'] : array();
		if ( $items ) {
			echo '<ul>';
			foreach ( $items as $item ) {
				echo '<li>' . esc_html( (string) ( $item['title'] ?? '' ) ) . '</li>';
			}
			echo '</ul>';
		}

		echo '<h3>' . esc_html__( 'Next articles', 'axon-synapse' ) . '</h3>';
		if ( ! $upcoming ) {
			echo '<p>' . esc_html__( 'No data yet', 'axon-synapse' ) . '</p>';
		} else {
			echo '<ul>';
			foreach ( $upcoming as $item ) {
				$day = isset( $item['date'] ) ? strtotime( (string) $item['date'] ) : false;
				printf(
					'<li>%s — %s</li>',
					esc_html( $day ? date_i18n( get_option( 'date_format' ), $day ) : '' ),
					esc_html( (string) ( $item['title'] ?? '' ) )
				);
			}
			echo '</ul>';
		}

		if ( ! empty( $links['planner'] ) ) {
			printf(
				'<p><a href="%s" target="_blank" rel="noopener noreferrer">%s</a></p>',
				esc_url( $links['planner'] ),
				esc_html__( 'Open in Synapse', 'axon-synapse' )
			);
		}
	}
}
