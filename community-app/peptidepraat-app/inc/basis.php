<?php
/** Database, instellingen en hulpfuncties. */

defined( 'ABSPATH' ) || exit;

function pcb_t( $naam ) {
	global $wpdb;
	return $wpdb->prefix . 'pcb_' . $naam;
}

/** Tijd in milliseconden; dient ook als versienummer om wijzigingen op te halen. */
function pcb_ms() {
	return (int) round( microtime( true ) * 1000 );
}

function pcb_standaard() {
	return array(
		'naam'         => 'PeptidePraat',
		'welkom'       => 'De community van peptidepraat.nl. Praat mee over onderzoek, labrapporten en bronnen.',
		'afzender'     => 'info@peptidepraat.nl', // Alleen om te tonen; versturen regelt WordPress.
		'dosering'     => 'waarschuwen', // waarschuwen | blokkeren | uit
		'sorteer'      => 'nieuw', // nieuw: laatste bericht bovenaan | vast: eigen volgorde
		'registratie'  => 'keuren', // open | keuren | link
		'uitnodiging'  => '',
		'dm'           => 1,
		'links'        => 1,
		'woorden'      => '',
		'artikelen'    => 0,
		'website'      => 1,
		'regels'       => "Geen doseringen of schema's. Ook niet \"wat ik zelf doe\".\nGeen verkoop. Geen shoplinks, kortingscodes of aanbiedingen, ook niet in privéberichten.\nClaims met bron. Noem de studie, of zeg dat het een mening is.\nDeel geen gezondheidsgegevens van jezelf of anderen.\nKritiek op een onderzoek mag. Op een persoon niet.\nDit is geen medisch advies. Ga met klachten naar je arts.",
	);
}

function pcb_inst( $sleutel = null ) {
	$alles = array_merge( pcb_standaard(), (array) get_option( 'pcb_instellingen', array() ) );
	return null === $sleutel ? $alles : $alles[ $sleutel ];
}

function pcb_inst_bewaar( $nieuw ) {
	update_option( 'pcb_instellingen', array_merge( pcb_inst(), $nieuw ) );
}

function pcb_installeer() {
	global $wpdb;
	require_once ABSPATH . 'wp-admin/includes/upgrade.php';
	$c = $wpdb->get_charset_collate();

	dbDelta( 'CREATE TABLE ' . pcb_t( 'chats' ) . " (
		id bigint(20) unsigned NOT NULL AUTO_INCREMENT,
		soort varchar(10) NOT NULL DEFAULT 'groep',
		naam varchar(80) NOT NULL DEFAULT '',
		omschrijving varchar(300) NOT NULL DEFAULT '',
		icoon varchar(20) NOT NULL DEFAULT '',
		map varchar(60) NOT NULL DEFAULT '',
		openbaar tinyint(1) NOT NULL DEFAULT 0,
		boven tinyint(1) NOT NULL DEFAULT 0,
		dicht tinyint(1) NOT NULL DEFAULT 0,
		volgorde int(11) NOT NULL DEFAULT 0,
		lid_a bigint(20) unsigned NOT NULL DEFAULT 0,
		lid_b bigint(20) unsigned NOT NULL DEFAULT 0,
		laatste_id bigint(20) unsigned NOT NULL DEFAULT 0,
		PRIMARY KEY  (id),
		KEY leden (lid_a,lid_b)
	) $c;" );

	dbDelta( 'CREATE TABLE ' . pcb_t( 'berichten' ) . " (
		id bigint(20) unsigned NOT NULL AUTO_INCREMENT,
		chat_id bigint(20) unsigned NOT NULL,
		user_id bigint(20) unsigned NOT NULL,
		tekst longtext NOT NULL,
		media longtext NOT NULL,
		poll longtext NOT NULL,
		antwoord_op bigint(20) unsigned NOT NULL DEFAULT 0,
		noemt varchar(255) NOT NULL DEFAULT '',
		door varchar(80) NOT NULL DEFAULT '',
		status varchar(10) NOT NULL DEFAULT 'live',
		stil tinyint(1) NOT NULL DEFAULT 0,
		vast tinyint(1) NOT NULL DEFAULT 0,
		bewerkt tinyint(1) NOT NULL DEFAULT 0,
		tijd bigint(20) unsigned NOT NULL,
		versie bigint(20) unsigned NOT NULL,
		PRIMARY KEY  (id),
		KEY chat (chat_id,status,id),
		KEY versie (chat_id,versie),
		KEY status (status,tijd),
		KEY user_id (user_id)
	) $c;" );

	dbDelta( 'CREATE TABLE ' . pcb_t( 'gelezen' ) . " (
		chat_id bigint(20) unsigned NOT NULL,
		user_id bigint(20) unsigned NOT NULL,
		laatst bigint(20) unsigned NOT NULL DEFAULT 0,
		gedempt tinyint(1) NOT NULL DEFAULT 0,
		wis bigint(20) unsigned NOT NULL DEFAULT 0,
		PRIMARY KEY  (chat_id,user_id),
		KEY user_id (user_id)
	) $c;" );

	dbDelta( 'CREATE TABLE ' . pcb_t( 'emoji' ) . " (
		bericht_id bigint(20) unsigned NOT NULL,
		user_id bigint(20) unsigned NOT NULL,
		emoji varchar(20) NOT NULL,
		PRIMARY KEY  (bericht_id,user_id)
	) $c;" );

	dbDelta( 'CREATE TABLE ' . pcb_t( 'stemmen' ) . " (
		bericht_id bigint(20) unsigned NOT NULL,
		user_id bigint(20) unsigned NOT NULL,
		optie tinyint(3) unsigned NOT NULL,
		PRIMARY KEY  (bericht_id,user_id)
	) $c;" );

	dbDelta( 'CREATE TABLE ' . pcb_t( 'rapporten' ) . " (
		id bigint(20) unsigned NOT NULL AUTO_INCREMENT,
		bericht_id bigint(20) unsigned NOT NULL,
		user_id bigint(20) unsigned NOT NULL,
		reden varchar(300) NOT NULL DEFAULT '',
		tijd bigint(20) unsigned NOT NULL,
		klaar tinyint(1) NOT NULL DEFAULT 0,
		PRIMARY KEY  (id),
		KEY klaar (klaar)
	) $c;" );

	dbDelta( 'CREATE TABLE ' . pcb_t( 'push' ) . " (
		id bigint(20) unsigned NOT NULL AUTO_INCREMENT,
		user_id bigint(20) unsigned NOT NULL,
		hash char(64) NOT NULL,
		endpoint text NOT NULL,
		gemeld bigint(20) unsigned NOT NULL DEFAULT 0,
		wacht varchar(1000) NOT NULL DEFAULT '',
		PRIMARY KEY  (id),
		UNIQUE KEY hash (hash),
		KEY user_id (user_id)
	) $c;" );

	dbDelta( 'CREATE TABLE ' . pcb_t( 'log' ) . " (
		id bigint(20) unsigned NOT NULL AUTO_INCREMENT,
		wie bigint(20) unsigned NOT NULL,
		wat varchar(20) NOT NULL,
		betreft bigint(20) unsigned NOT NULL DEFAULT 0,
		extra varchar(120) NOT NULL DEFAULT '',
		tijd bigint(20) unsigned NOT NULL,
		PRIMARY KEY  (id),
		KEY tijd (tijd)
	) $c;" );

	dbDelta( 'CREATE TABLE ' . pcb_t( 'media' ) . " (
		id bigint(20) unsigned NOT NULL AUTO_INCREMENT,
		user_id bigint(20) unsigned NOT NULL,
		bericht_id bigint(20) unsigned NOT NULL DEFAULT 0,
		soort varchar(10) NOT NULL,
		pad varchar(255) NOT NULL,
		naam varchar(120) NOT NULL DEFAULT '',
		breedte int(11) NOT NULL DEFAULT 0,
		hoogte int(11) NOT NULL DEFAULT 0,
		tijd bigint(20) unsigned NOT NULL,
		PRIMARY KEY  (id),
		KEY bericht_id (bericht_id),
		KEY user_id (user_id)
	) $c;" );

	if ( ! $wpdb->get_var( 'SELECT COUNT(*) FROM ' . pcb_t( 'chats' ) ) ) {
		$start = array(
			array( 'kanaal', 'Mededelingen', 'Nieuws van de beheerder', '📣', 1 ),
			array( 'groep', 'Algemeen', 'Stel je voor en praat mee', '💬', 0 ),
			array( 'groep', 'COA & labrapporten', 'Certificaten delen en samen lezen', '🔬', 0 ),
			array( 'groep', 'Onderzoek & nieuws', 'Studies, papers en artikelen', '📚', 0 ),
			array( 'groep', 'Brabant', 'Voor leden uit Brabant, bijvoorbeeld voor meet-ups', '📍', 0 ),
		);
		foreach ( $start as $i => $r ) {
			$wpdb->insert( pcb_t( 'chats' ), array(
				'soort'        => $r[0],
				'naam'         => $r[1],
				'omschrijving' => $r[2],
				'icoon'        => $r[3],
				'openbaar'     => $r[4],
				'volgorde'     => $i,
			) );
		}
	}

	// Eenmalig: bestaande provinciegroepen samen in één map (vanaf 1.7.0).
	if ( ! get_option( 'pcb_provincies' ) ) {
		foreach ( $wpdb->get_results( 'SELECT id, naam FROM ' . pcb_t( 'chats' ) . " WHERE soort = 'groep' AND map = ''" ) as $c ) {
			if ( pcb_is_provincie( $c->naam ) ) {
				$wpdb->update( pcb_t( 'chats' ), array( 'map' => 'Provincies' ), array( 'id' => $c->id ) );
			}
		}
		add_option( 'pcb_provincies', 1 );
	}

	// Eenmalig: het nieuwskanaal blijft bovenaan staan (vanaf 2.0.0).
	if ( ! get_option( 'pcb_bovenaan' ) ) {
		$wpdb->query( 'UPDATE ' . pcb_t( 'chats' ) . " SET boven = 1 WHERE soort = 'kanaal' AND naam = 'Mededelingen'" );
		add_option( 'pcb_bovenaan', 1 );
	}

	if ( ! pcb_inst( 'uitnodiging' ) ) {
		pcb_inst_bewaar( array( 'uitnodiging' => wp_generate_password( 12, false ) ) );
	}
	if ( 'Peptide Community Brabant' === pcb_inst( 'naam' ) ) { // Naam uit versie 1.0.0.
		$std = pcb_standaard();
		pcb_inst_bewaar( array( 'naam' => $std['naam'], 'welkom' => $std['welkom'] ) );
	}
	pcb_push_sleutels();
	if ( ! wp_next_scheduled( 'pcb_opruimen' ) ) {
		wp_schedule_event( time() + 3600, 'daily', 'pcb_opruimen' );
	}
	update_option( 'pcb_versie', PCB_VERSIE );
	pcb_cache_leeg();
}
register_activation_hook( PCB_BESTAND, 'pcb_installeer' );

function pcb_is_provincie( $naam ) {
	return (bool) preg_match( '/^((noord|zuid)holland|(noord)?brabant|utrecht|zeeland|gelderland|overijssel|drenthe|friesland|fryslan|groningen|flevoland|limburg)$/', preg_replace( '/[^a-z]/', '', strtolower( remove_accents( $naam ) ) ) );
}

register_deactivation_hook( PCB_BESTAND, function () {
	wp_clear_scheduled_hook( 'pcb_opruimen' );
	wp_unschedule_hook( 'pcb_push' );
	wp_unschedule_hook( 'pcb_plan' );
} );

// Ook na een update via een nieuwe zip moet de database kloppen.
add_action( 'init', function () {
	if ( get_option( 'pcb_versie' ) !== PCB_VERSIE ) {
		pcb_installeer();
	}
}, 5 );

/** Geüploade bestanden die nooit verstuurd zijn, na een dag weggooien. */
add_action( 'pcb_opruimen', function () {
	global $wpdb;
	$avatars = array_map( 'intval', $wpdb->get_col( "SELECT meta_value FROM {$wpdb->usermeta} WHERE meta_key = 'pcb_avatar'" ) );
	$rijen   = $wpdb->get_results( $wpdb->prepare( 'SELECT * FROM ' . pcb_t( 'media' ) . ' WHERE bericht_id = 0 AND tijd < %d LIMIT 500', pcb_ms() - DAY_IN_SECONDS * 1000 ) );
	foreach ( $rijen as $m ) {
		if ( ! in_array( (int) $m->id, $avatars, true ) ) {
			pcb_media_weg( $m );
		}
	}
} );

function pcb_fout( $tekst, $code = 400 ) {
	return new WP_Error( 'pcb', $tekst, array( 'status' => $code ) );
}

/** Rem op misbruik: geeft false als het te vaak gebeurt. */
function pcb_rem( $wat, $max, $seconden ) {
	$sleutel = 'pcb_r_' . md5( $wat );
	$stand   = get_transient( $sleutel );
	if ( ! is_array( $stand ) || $stand[1] < time() ) {
		$stand = array( 0, time() + $seconden );
	}
	if ( $stand[0] >= $max ) {
		return false;
	}
	$stand[0]++;
	set_transient( $sleutel, $stand, max( 1, $stand[1] - time() ) );
	return true;
}

function pcb_ip() {
	return isset( $_SERVER['REMOTE_ADDR'] ) ? (string) $_SERVER['REMOTE_ADDR'] : '';
}

/** Regels tekst opschonen; de app toont alles als platte tekst. */
function pcb_tekst( $t, $max ) {
	$t = wp_check_invalid_utf8( (string) $t );
	$t = preg_replace( '/[\x00-\x08\x0B-\x1F\x7F]/', '', str_replace( "\r\n", "\n", $t ) );
	return trim( mb_substr( $t, 0, $max ) );
}

function pcb_regel( $t, $max ) {
	return trim( preg_replace( '/\s+/u', ' ', pcb_tekst( $t, $max ) ) );
}

/** Alle routes van de app. $wie: gast | bekend (ook wachtend) | lid | staf | baas. */
function pcb_route( $methode, $pad, $wie, $functie ) {
	add_action( 'rest_api_init', function () use ( $methode, $pad, $wie, $functie ) {
		register_rest_route( 'pcb/v1', $pad, array(
			'methods'             => $methode,
			'permission_callback' => function ( $r ) use ( $wie ) {
				// Eigen header: andere websites kunnen zo geen formulieren naar de app sturen.
				if ( ! $r->get_header( 'x_pcb' ) ) {
					return pcb_fout( 'Open de app opnieuw.', 403 );
				}
				if ( 'gast' === $wie ) {
					return true;
				}
				if ( ! is_user_logged_in() ) {
					return pcb_fout( 'Log eerst in.', 401 );
				}
				if ( 'bekend' === $wie && 'ban' === pcb_toegang( get_current_user_id() ) ) {
					return pcb_fout( 'Je hebt geen toegang.', 403 );
				}
				if ( 'lid' === $wie && ! pcb_is_lid() ) {
					return pcb_fout( 'Je hebt (nog) geen toegang.', 403 );
				}
				if ( 'staf' === $wie && ! pcb_is_staf() ) {
					return pcb_fout( 'Alleen voor beheerders.', 403 );
				}
				if ( 'baas' === $wie && ! pcb_is_baas() ) {
					return pcb_fout( 'Alleen de baas kan dit.', 403 );
				}
				return true;
			},
			'callback'            => $functie,
		) );
	} );
}

add_filter( 'rest_post_dispatch', function ( $antwoord, $server, $r ) {
	if ( 0 === strpos( $r->get_route(), '/pcb/v1' ) ) {
		foreach ( wp_get_nocache_headers() as $k => $v ) {
			if ( $v ) {
				$antwoord->header( $k, $v );
			}
		}
	}
	return $antwoord;
}, 10, 3 );
