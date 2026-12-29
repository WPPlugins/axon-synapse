<?php
/**
 * Plugin Name:       AxonSynapse
 * Plugin URI:        https://axon-synapse.com
 * Description:       Connect your WordPress blog with AxonSynapse.
 * Version:           0.4.0
 * Requires at least: 6.5
 * Requires PHP:      7.4
 * Author:            AxonSynapse
 * License:           GPL-2.0-or-later
 * License URI:       https://www.gnu.org/licenses/gpl-2.0.html
 * Text Domain:       axon-synapse
 *
 * @package AxonSynapse
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

define( 'AXON_SYNAPSE_VERSION', '0.4.0' );
define( 'AXON_SYNAPSE_FILE', __FILE__ );
define( 'AXON_SYNAPSE_DIR', plugin_dir_path( __FILE__ ) );

require_once AXON_SYNAPSE_DIR . 'includes/class-client.php';
require_once AXON_SYNAPSE_DIR . 'includes/class-connection.php';
require_once AXON_SYNAPSE_DIR . 'includes/class-rest.php';
require_once AXON_SYNAPSE_DIR . 'includes/class-admin.php';
require_once AXON_SYNAPSE_DIR . 'includes/class-post-hooks.php';
require_once AXON_SYNAPSE_DIR . 'includes/class-dashboard-widget.php';
require_once AXON_SYNAPSE_DIR . 'includes/class-copilot.php';
require_once AXON_SYNAPSE_DIR . 'includes/class-editor.php';

AxonSynapse\Post_Hooks::register();
AxonSynapse\Dashboard_Widget::register();
AxonSynapse\Copilot::register();
AxonSynapse\Editor::register();

add_action( 'rest_api_init', array( 'AxonSynapse\\Rest', 'register_routes' ) );
add_action( 'admin_menu', array( 'AxonSynapse\\Admin', 'register_menu' ) );
add_action( 'admin_post_axon_synapse_connect', array( 'AxonSynapse\\Admin', 'handle_connect' ) );
add_action( 'admin_post_axon_synapse_disconnect', array( 'AxonSynapse\\Admin', 'handle_disconnect' ) );
add_action( 'admin_post_axon_synapse_dismiss_revoke', array( 'AxonSynapse\\Admin', 'handle_dismiss_revoke' ) );
