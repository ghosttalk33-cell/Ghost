<?php
/**
 * Plugin Name: Peptide Community Brabant
 * Description: Je eigen chat-app op /app: groepen, mededelingen, privéberichten, foto's, spraakberichten en polls. Jij bent de baas.
 * Version: 1.0.0
 * Requires at least: 6.0
 * Requires PHP: 7.4
 * Author: PeptidePraat
 * License: GPL-2.0-or-later
 */

defined( 'ABSPATH' ) || exit;

define( 'PCB_VERSIE', '1.0.0' );
define( 'PCB_MAP', plugin_dir_path( __FILE__ ) );
define( 'PCB_URL', plugin_dir_url( __FILE__ ) );
define( 'PCB_BESTAND', __FILE__ );

require PCB_MAP . 'inc/basis.php';
require PCB_MAP . 'inc/leden.php';
require PCB_MAP . 'inc/chat.php';
require PCB_MAP . 'inc/beheer.php';
require PCB_MAP . 'inc/push.php';
require PCB_MAP . 'inc/pagina.php';
