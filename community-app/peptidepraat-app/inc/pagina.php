<?php
/** De app zelf op /app/, plus manifest en service worker. */

defined( 'ABSPATH' ) || exit;

function pcb_app_url() {
	return home_url( '/app/' );
}

add_action( 'init', function () {
	$pad = wp_parse_url( isset( $_SERVER['REQUEST_URI'] ) ? $_SERVER['REQUEST_URI'] : '', PHP_URL_PATH );
	$app = wp_parse_url( pcb_app_url(), PHP_URL_PATH );
	if ( rtrim( (string) $pad, '/' ) !== rtrim( $app, '/' ) ) {
		return;
	}
	if ( ! defined( 'DONOTCACHEPAGE' ) ) {
		define( 'DONOTCACHEPAGE', true );
	}
	if ( $pad !== $app ) {
		wp_safe_redirect( pcb_app_url() );
		exit;
	}
	nocache_headers();
	header( 'X-Content-Type-Options: nosniff' );
	status_header( 200 );
	switch ( isset( $_GET['pp'] ) ? $_GET['pp'] : '' ) {
		case 'sessie':
			pcb_json( pcb_sessie() );
			// Stopt hierboven.
		case 'laatste':
			pcb_json( pcb_push_laatste() );
		case 'manifest':
			pcb_manifest();
		case 'sw':
			header( 'Content-Type: text/javascript; charset=utf-8' );
			echo 'const VERSIE = ' . wp_json_encode( PCB_VERSIE ) . ', MAP = ' . wp_json_encode( PCB_URL . 'assets/' ) . ", APP = " . wp_json_encode( pcb_app_url() ) . ";\n";
			readfile( PCB_MAP . 'assets/sw.js' );
			exit;
		default:
			pcb_pagina();
	}
}, 20 );

function pcb_json( $d ) {
	header( 'Content-Type: application/json; charset=utf-8' );
	echo wp_json_encode( $d );
	exit;
}

function pcb_manifest() {
	header( 'Content-Type: application/manifest+json; charset=utf-8' );
	$naam = pcb_inst( 'naam' );
	$u    = isset( $_GET['u'] ) && is_string( $_GET['u'] ) ? wp_unslash( $_GET['u'] ) : '';
	echo wp_json_encode( array(
		'id'               => wp_parse_url( pcb_app_url(), PHP_URL_PATH ),
		'name'             => $naam,
		'short_name'       => mb_substr( $naam, 0, 12 ),
		'description'      => pcb_inst( 'welkom' ),
		'lang'             => 'nl',
		'start_url'        => pcb_app_url() . ( pcb_uitgenodigd( $u ) ? '#/uitnodiging/' . rawurlencode( $u ) : '' ),
		'scope'            => pcb_app_url(),
		'display'          => 'standalone',
		'background_color' => '#060b16',
		'theme_color'      => '#060b16',
		'icons'            => array(
			array( 'src' => PCB_URL . 'assets/icoon-192.png?i=3', 'sizes' => '192x192', 'type' => 'image/png' ),
			array( 'src' => PCB_URL . 'assets/icoon-512.png?i=3', 'sizes' => '512x512', 'type' => 'image/png' ),
			array( 'src' => PCB_URL . 'assets/icoon-vol.png?i=3', 'sizes' => '512x512', 'type' => 'image/png', 'purpose' => 'maskable' ),
		),
		// Android toont deze in het installatievenster, net als in de Play Store.
		'screenshots'      => array_map( function ( $s ) {
			return array( 'src' => PCB_URL . 'assets/scherm-' . $s[0] . '.jpg?i=1', 'sizes' => '824x1678', 'type' => 'image/jpeg', 'form_factor' => 'narrow', 'label' => $s[1] );
		}, array( array( 1, 'Al je groepen op één plek' ), array( 2, 'Praat mee' ), array( 3, 'Jouw profiel' ) ) ),
		'categories'       => array( 'social', 'education' ),
	) );
	exit;
}

function pcb_pagina() {
	$u     = PCB_URL . 'assets/';
	$v     = '?v=' . PCB_VERSIE;
	$up    = wp_parse_url( wp_get_upload_dir()['baseurl'] );
	$eigen = "'self' " . $up['scheme'] . '://' . $up['host'] . ( isset( $up['port'] ) ? ':' . $up['port'] : '' );
	header( 'Content-Type: text/html; charset=utf-8' );
	header( "Content-Security-Policy: default-src 'none'; script-src $eigen; style-src $eigen 'unsafe-inline'; img-src $eigen data: blob:; media-src $eigen blob:; font-src $eigen; connect-src $eigen blob:; manifest-src 'self'; worker-src 'self'; frame-src https://www.youtube-nocookie.com; base-uri 'none'; form-action 'self'; frame-ancestors 'none'" );
	header( 'Referrer-Policy: strict-origin-when-cross-origin' );
	header( 'Permissions-Policy: camera=(), geolocation=(), microphone=(self)' );
	$config = array(
		'api'   => esc_url_raw( rest_url( 'pcb/v1' ) ),
		'app'   => pcb_app_url(),
		'map'   => $u,
		'emoji' => PCB_EMOJI,
		'site'  => home_url( '/' ),
		'privacy' => get_privacy_policy_url() ? get_privacy_policy_url() : home_url( '/privacy/' ),
		'login' => wp_login_url( pcb_app_url() ),
	);
	?>
<!DOCTYPE html>
<html lang="nl">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover, interactive-widget=resizes-content">
<title><?php echo esc_html( pcb_inst( 'naam' ) ); ?></title>
<meta name="description" content="<?php echo esc_attr( pcb_inst( 'welkom' ) ); ?>">
<meta name="theme-color" content="#f6f8fc" media="(prefers-color-scheme: light)">
<meta name="theme-color" content="#060b16" media="(prefers-color-scheme: dark)">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-title" content="<?php echo esc_attr( mb_substr( pcb_inst( 'naam' ), 0, 12 ) ); ?>">
<meta name="apple-mobile-web-app-status-bar-style" content="default">
<link rel="manifest" href="<?php echo esc_url( pcb_app_url() . '?pp=manifest' ); ?>">
<link rel="icon" href="<?php echo esc_url( $u . 'icoon-192.png?i=3' ); ?>">
<link rel="apple-touch-icon" href="<?php echo esc_url( $u . 'icoon-vol.png?i=3' ); ?>">
<link rel="stylesheet" href="<?php echo esc_url( $u . 'app.css' . $v ); ?>">
</head>
<body>
<div id="app"><div class="start" role="status" aria-label="Laden"><img src="<?php echo esc_url( $u . 'icoon-192.png?i=3' ); ?>" alt="" width="112" height="112"><i></i></div></div>
<noscript>Zet JavaScript aan om de app te gebruiken.</noscript>
<script type="application/json" id="config"><?php echo wp_json_encode( $config, JSON_HEX_TAG | JSON_HEX_AMP ); ?></script>
<script src="<?php echo esc_url( $u . 'app.js' . $v ); ?>" defer></script>
</body>
</html>
	<?php
	exit;
}

/* ---------- Kleine pagina in WordPress-beheer ---------- */

add_action( 'admin_menu', function () {
	add_menu_page( 'Community-app', 'Community-app', 'manage_options', 'pcb', function () {
		echo '<div class="wrap"><h1>' . esc_html( pcb_inst( 'naam' ) ) . '</h1><p>Je app staat klaar op <a href="' . esc_url( pcb_app_url() ) . '"><strong>' . esc_html( pcb_app_url() ) . '</strong></a>.</p>';
		echo '<p>Alles regel je in de app zelf: tik onderin op <strong>Beheer</strong>. Je bent al ingelogd met dit account.</p>';
		if ( ! get_option( 'permalink_structure' ) ) {
			echo '<div class="notice notice-error inline"><p>Zet bij Instellingen &gt; Permalinks een andere keuze dan "Eenvoudig" aan, anders werkt /app niet.</p></div>';
		}
		if ( ! pcb_push_publiek() ) {
			echo '<div class="notice notice-warning inline"><p>Je hosting mist OpenSSL-ondersteuning. De app werkt, maar zonder pushmeldingen.</p></div>';
		}
		echo '<p><a class="button button-primary" href="' . esc_url( pcb_app_url() ) . '">Open de app</a></p></div>';
	}, 'dashicons-format-chat', 26 );
} );
