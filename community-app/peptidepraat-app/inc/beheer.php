<?php
/** Alles voor de baas en de moderators. */

defined( 'ABSPATH' ) || exit;

function pcb_wachtenden() {
	return get_users( array( 'meta_key' => 'pcb_wacht', 'meta_value' => '1', 'fields' => 'ID', 'number' => 200 ) );
}

function pcb_beheer_aantal() {
	global $wpdb;
	return count( pcb_wachtenden() ) + (int) $wpdb->get_var( 'SELECT COUNT(*) FROM ' . pcb_t( 'rapporten' ) . ' WHERE klaar = 0' );
}

function pcb_welkomsttekst( $c ) {
	$app     = pcb_inst( 'naam' );
	$teksten = array(
		'Mededelingen'       => "*Welkom bij $app!* 👋\n\nFijn dat je er bent. Hier praten we over onderzoek, labrapporten en bronnen.\n\n1. Lees de huisregels bij Ik.\n2. Zet je meldingen aan, dan mis je niets.\n3. Stel je even voor in Algemeen.\n\nIn dit kanaal lees je het nieuws van de beheerder.",
		'Algemeen'           => "*Welkom in Algemeen!* 💬\n\nStel je even voor:\n• Hoe mogen we je noemen?\n• Waar kom je vandaan?\n• Over welk onderwerp lees je je in?\n\nEen bijnaam is prima. Deel geen gezondheidsgegevens.",
		'COA & labrapporten' => "*Welkom bij COA & labrapporten!* 🔬\n\nHeb je een certificaat en weet je niet wat er staat? Deel het hier als foto of PDF, dan lezen we het samen.\n\nHaal eerst je naam en bestelgegevens eraf. En onthoud: een COA zegt iets over één lot, niet over alles van een merk.",
		'Onderzoek & nieuws' => "*Welkom bij Onderzoek & nieuws!* 📚\n\nHier delen we studies, papers en artikelen. Zet er kort bij:\n• Waar gaat het over?\n• Is het onderzocht in cellen, dieren of mensen?\n• De link naar de bron.",
		'Brabant'            => "*Welkom in de groep Brabant!* 📍\n\nDeze groep is voor leden uit Brabant. Laat weten uit welke stad of welk dorp je komt, en of je een meet-up leuk zou vinden.",
	);
	return isset( $teksten[ $c->naam ] ) ? $teksten[ $c->naam ] : '*Welkom in ' . $c->naam . "!* 👋\n\n" . ( $c->omschrijving ? $c->omschrijving . ".\n\n" : '' ) . 'Praat gerust mee.';
}

pcb_route( 'GET', '/beheer', 'staf', function () {
	global $wpdb;
	$b       = pcb_t( 'berichten' );
	$wachten = array();
	foreach ( pcb_wachtenden() as $id ) {
		$wachten[] = pcb_lid( $id ) + array( 'sinds' => (int) get_user_meta( $id, 'pcb_lid', true ) * 1000 );
	}
	$rapporten = array();
	foreach ( $wpdb->get_results( 'SELECT r.*, r.id AS rid, b.tekst, b.media, b.poll, b.status, b.chat_id, b.user_id AS schrijver FROM ' . pcb_t( 'rapporten' ) . " r JOIN $b b ON b.id = r.bericht_id WHERE r.klaar = 0 ORDER BY r.id DESC LIMIT 100" ) as $r ) {
		$rapporten[] = array(
			'id'      => (int) $r->rid,
			'bericht' => (int) $r->bericht_id,
			'chat'    => (int) $r->chat_id,
			'door'    => pcb_naam( $r->user_id ),
			'van'     => pcb_lid( $r->schrijver ),
			'reden'   => $r->reden,
			'tekst'   => pcb_kort( $r, 600 ),
			'media'   => $r->media ? json_decode( $r->media, true ) : array(),
			'tijd'    => (int) $r->tijd,
		);
	}
	$gepland = array();
	foreach ( $wpdb->get_results( "SELECT b.*, c.naam FROM $b b JOIN " . pcb_t( 'chats' ) . " c ON c.id = b.chat_id WHERE b.status = 'gepland' ORDER BY b.tijd LIMIT 100" ) as $g ) {
		$gepland[] = array( 'id' => (int) $g->id, 'chat' => $g->naam, 'tekst' => pcb_kort( $g, 200 ), 'tijd' => (int) $g->tijd );
	}
	$week = pcb_ms() - WEEK_IN_SECONDS * 1000;
	$uit  = array(
		'wachten'   => $wachten,
		'rapporten' => $rapporten,
		'gepland'   => $gepland,
		'cijfers'   => array(
			'leden'     => (int) $wpdb->get_var( "SELECT COUNT(*) FROM {$wpdb->usermeta} WHERE meta_key = 'pcb_lid'" ) - count( $wachten ),
			'berichten' => (int) $wpdb->get_var( $wpdb->prepare( "SELECT COUNT(*) FROM $b WHERE status = 'live' AND tijd > %d", $week ) ),
			'actief'    => (int) $wpdb->get_var( $wpdb->prepare( "SELECT COUNT(DISTINCT user_id) FROM $b WHERE tijd > %d", $week ) ),
		),
		'overzicht'   => pcb_is_baas() ? pcb_overzicht() : null,
		'uitnodiging' => pcb_app_url() . '#/uitnodiging/' . pcb_inst( 'uitnodiging' ),
	);
	// Voorstel voor een eerste bericht in groepen waar nog niets staat.
	$uit['welkom'] = array();
	foreach ( $wpdb->get_results( 'SELECT * FROM ' . pcb_t( 'chats' ) . " WHERE soort <> 'prive' AND laatste_id = 0 ORDER BY volgorde, id" ) as $c ) {
		$uit['welkom'][] = array( 'id' => (int) $c->id, 'naam' => $c->icoon . ' ' . $c->naam, 'tekst' => pcb_welkomsttekst( $c ) );
	}
	if ( pcb_is_baas() ) {
		$uit['inst'] = pcb_inst();
		unset( $uit['inst']['uitnodiging'] );
	}
	return $uit;
} );

pcb_route( 'POST', '/lid/(?P<id>\d+)/actie', 'staf', function ( $r ) {
	$id   = (int) $r['id'];
	$baas = pcb_is_baas();
	if ( ! get_user_meta( $id, 'pcb_lid', true ) && ! get_user_meta( $id, 'pcb_ban', true ) ) {
		return pcb_fout( 'Dit lid bestaat niet meer.', 404 );
	}
	if ( pcb_is_baas( $id ) || ( pcb_is_staf( $id ) && ! $baas ) ) {
		return pcb_fout( 'Dit kan niet bij een beheerder.', 403 );
	}
	switch ( $r['actie'] ) {
		case 'goedkeuren':
			delete_user_meta( $id, 'pcb_wacht' );
			pcb_begin_gelezen( $id );
			$u = get_userdata( $id );
			pcb_push_lid( $id, 'Je bent erbij! 🎉', 'Je bent toegelaten tot ' . pcb_inst( 'naam' ) . '. Tik om mee te praten.', '/' );
			wp_mail( $u->user_email, 'Je bent toegelaten tot ' . pcb_inst( 'naam' ), "Welkom!\n\nJe aanmelding is goedgekeurd. Je kunt nu meepraten:\n" . pcb_app_url() );
			break;
		case 'afwijzen':
		case 'ban':
			delete_user_meta( $id, 'pcb_wacht' );
			delete_user_meta( $id, 'pcb_rol' );
			update_user_meta( $id, 'pcb_ban', time() );
			break;
		case 'ban-wis':
			delete_user_meta( $id, 'pcb_rol' );
			update_user_meta( $id, 'pcb_ban', time() );
			pcb_wis_berichten( $id, false );
			break;
		case 'unban':
			delete_user_meta( $id, 'pcb_ban' );
			break;
		case 'stil':
			update_user_meta( $id, 'pcb_stil', time() + min( 720, max( 1, (int) $r['uren'] ) ) * HOUR_IN_SECONDS );
			break;
		case 'stil-uit':
			delete_user_meta( $id, 'pcb_stil' );
			break;
		case 'mod':
		case 'mod-weg':
			if ( ! $baas ) {
				return pcb_fout( 'Alleen de baas kan dit.', 403 );
			}
			update_user_meta( $id, 'pcb_rol', 'mod' === $r['actie'] ? 'mod' : '' );
			break;
		default:
			return pcb_fout( 'Onbekende actie.' );
	}
	pcb_log( $r['actie'], $id );
	pcb_puls_alles();
	return array( 'ok' => 1 );
} );

pcb_route( 'POST', '/rapport/(?P<id>\d+)/klaar', 'staf', function ( $r ) {
	global $wpdb;
	$wpdb->update( pcb_t( 'rapporten' ), array( 'klaar' => 1 ), array( 'id' => (int) $r['id'] ) );
	pcb_log( 'klacht', (int) $wpdb->get_var( $wpdb->prepare( 'SELECT b.user_id FROM ' . pcb_t( 'rapporten' ) . ' r JOIN ' . pcb_t( 'berichten' ) . ' b ON b.id = r.bericht_id WHERE r.id = %d', $r['id'] ) ) );
	pcb_puls( 0 );
	return array( 'ok' => 1 );
} );

pcb_route( 'POST', '/chats/bewaar', 'baas', function ( $r ) {
	global $wpdb;
	$d = array(
		'soort'        => 'kanaal' === $r['soort'] ? 'kanaal' : 'groep',
		'naam'         => pcb_regel( $r['naam'], 60 ),
		'omschrijving' => pcb_regel( $r['omschrijving'], 200 ),
		'icoon'        => pcb_regel( $r['icoon'], 8 ),
		'map'          => pcb_regel( $r['map'], 30 ),
		'openbaar'     => 'kanaal' === $r['soort'] && ! empty( $r['openbaar'] ) ? 1 : 0,
		'dicht'        => empty( $r['dicht'] ) ? 0 : 1,
		'boven'        => empty( $r['boven'] ) ? 0 : 1,
	);
	if ( '' === $d['naam'] ) {
		return pcb_fout( 'Geef de chat een naam.' );
	}
	if ( (int) $r['id'] ) {
		if ( null === $r['map'] ) {
			unset( $d['map'], $d['boven'] ); // Een oudere app kent mappen niet; laat ze dan staan.
		}
		$wpdb->update( pcb_t( 'chats' ), $d, array( 'id' => (int) $r['id'] ) );
		pcb_log( 'groep-pas', 0, $d['naam'] );
		pcb_puls( (int) $r['id'] );
		return array( 'id' => (int) $r['id'] );
	}
	$d['volgorde'] = 1 + (int) $wpdb->get_var( 'SELECT MAX(volgorde) FROM ' . pcb_t( 'chats' ) );
	$wpdb->insert( pcb_t( 'chats' ), $d );
	$id = (int) $wpdb->insert_id;
	pcb_log( 'groep', 0, $d['naam'] );
	pcb_puls( 0 );
	return array( 'id' => $id );
} );

pcb_route( 'POST', '/chats/(?P<id>\d+)/weg', 'baas', function ( $r ) {
	global $wpdb;
	$c = pcb_chat( $r['id'] );
	if ( is_wp_error( $c ) || 'prive' === $c->soort ) {
		return pcb_fout( 'Deze chat bestaat niet.', 404 );
	}
	foreach ( $wpdb->get_results( $wpdb->prepare( 'SELECT * FROM ' . pcb_t( 'berichten' ) . " WHERE chat_id = %d AND status <> 'weg'", $c->id ) ) as $b ) {
		pcb_bericht_weg( $b );
	}
	$wpdb->delete( pcb_t( 'berichten' ), array( 'chat_id' => $c->id ) );
	$wpdb->delete( pcb_t( 'gelezen' ), array( 'chat_id' => $c->id ) );
	$wpdb->delete( pcb_t( 'chats' ), array( 'id' => $c->id ) );
	pcb_log( 'groep-weg', 0, $c->naam );
	pcb_puls( $c->id );
	return array( 'ok' => 1 );
} );

pcb_route( 'POST', '/instellingen', 'baas', function ( $r ) {
	$n = array(
		'naam'        => pcb_regel( $r['naam'], 50 ),
		'welkom'      => pcb_tekst( $r['welkom'], 500 ),
		'afzender'    => sanitize_email( (string) $r['afzender'] ),
		'regels'      => pcb_tekst( $r['regels'], 4000 ),
		'woorden'     => pcb_tekst( $r['woorden'], 4000 ),
		'dosering'    => in_array( $r['dosering'], array( 'waarschuwen', 'blokkeren', 'uit' ), true ) ? $r['dosering'] : pcb_inst( 'dosering' ),
		'registratie' => in_array( $r['registratie'], array( 'open', 'keuren', 'link' ), true ) ? $r['registratie'] : 'keuren',
	);
	foreach ( array( 'dm', 'links', 'artikelen', 'website' ) as $k ) {
		$n[ $k ] = empty( $r[ $k ] ) ? 0 : 1;
	}
	if ( '' === $n['naam'] ) {
		return pcb_fout( 'Geef je community een naam.' );
	}
	$website = (int) pcb_inst( 'website' );
	pcb_inst_bewaar( $n );
	pcb_log( 'inst' );
	if ( $website !== $n['website'] ) {
		pcb_cache_leeg();
	}
	return array( 'ok' => 1 );
} );

/** Nieuwe uitnodigingslink; de oude werkt dan niet meer. */
pcb_route( 'POST', '/uitnodiging/nieuw', 'baas', function () {
	pcb_inst_bewaar( array( 'uitnodiging' => wp_generate_password( 12, false ) ) );
	pcb_log( 'link' );
	return array( 'ok' => 1 );
} );
