<?php
/** Zoeken in alles, doorsturen, foto's per groep, wachtwoord herstellen, provincie, volgorde, overzicht en logboek. */

defined( 'ABSPATH' ) || exit;

const PCB_PROVINCIES = array( 'Drenthe', 'Flevoland', 'Friesland', 'Gelderland', 'Groningen', 'Limburg', 'Noord-Brabant', 'Noord-Holland', 'Overijssel', 'Utrecht', 'Zeeland', 'Zuid-Holland' );

/* ---------- Doseringen ---------- */

/**
 * Lijkt dit op een gebruiksadvies? Alleen een hoeveelheid is niet genoeg ("flesje van 5 mg" op een labrapport mag),
 * er moet ook iets over gebruik bij staan, dicht bij elkaar.
 */
function pcb_is_dosering( $tekst ) {
	$veel    = '(?<![\p{L}\p{N}])\d+(?:[.,]\d+)?\s?(?:mcg|µg|μg|ug|mg|iu|ie|i\.e\.|units?|eenheden|microgram|milligram)(?![\p{L}])';
	$gebruik = '(?:per|elke|iedere|om\s+de|a|every)\s+(?:dag|week|maand|ochtend|avond|nacht|day|week)|dagelijks|wekelijks|daags|daily|weekly|\d\s?x\s?(?:per|in)|(?<!\p{L})(?:injecteer|injecteren|spuit|spuiten|prik|prikken|doseer|doseren|dosering|dosis|neem|nemen|nam|genomen|slik|slikken|gebruik\s+ik|ik\s+gebruik|opbouwen|afbouwen|kuur|cyclus|eod|dose|inject|take)(?!\p{L})';
	return (bool) preg_match( "~$veel.{0,70}?(?:$gebruik)|(?:$gebruik).{0,70}?$veel~isu", $tekst );
}

/** Mag dit, gezien de huisregel over doseringen? Geeft true of een fout. */
function pcb_dosering_mag( $tekst, $c, $toch ) {
	$stand = pcb_inst( 'dosering' );
	if ( 'uit' === $stand || 'prive' === $c->soort || pcb_is_staf() || ! pcb_is_dosering( $tekst ) ) {
		return true;
	}
	if ( 'blokkeren' === $stand ) {
		return pcb_fout( 'Dit lijkt op een dosering. Die mogen hier niet staan.' );
	}
	return $toch ? true : new WP_Error( 'pcb_dosering', 'Dit lijkt op een dosering. Volgens de huisregels delen we die hier niet.', array( 'status' => 409 ) );
}

/* ---------- Iemand noemen ---------- */

/** Leden die met @naam in de tekst staan, als ",3,8,". */
function pcb_noemt( $tekst ) {
	global $wpdb;
	if ( false === strpos( $tekst, '@' ) ) {
		return '';
	}
	$namen = $wpdb->get_results( $wpdb->prepare( "SELECT user_id, meta_value AS naam FROM {$wpdb->usermeta} WHERE meta_key = 'pcb_naam' AND meta_value <> '' AND LOCATE(CONCAT('@', meta_value), %s) > 0 LIMIT 50", $tekst ) );
	usort( $namen, function ( $a, $b ) {
		return mb_strlen( $b->naam ) - mb_strlen( $a->naam ); // "@Jan Peter" gaat voor "@Jan".
	} );
	$ids = array();
	foreach ( $namen as $n ) {
		$over = preg_replace( '/(?<![\p{L}\p{N}])@' . preg_quote( $n->naam, '/' ) . '(?![\p{L}\p{N}])/iu', ' ', $tekst, -1, $aantal );
		if ( $aantal && count( $ids ) < 10 && 'ok' === pcb_toegang( $n->user_id ) ) {
			$ids[] = (int) $n->user_id;
			$tekst = $over;
		}
	}
	return $ids ? ',' . implode( ',', $ids ) . ',' : '';
}

function pcb_noemt_lijst( $noemt ) {
	return array_values( array_map( 'intval', array_filter( explode( ',', (string) $noemt ) ) ) );
}

/* ---------- Zoeken in alle chats ---------- */

pcb_route( 'GET', '/zoek', 'lid', function ( $r ) {
	global $wpdb;
	$ik = get_current_user_id();
	$q  = pcb_regel( $r['q'], 60 );
	if ( mb_strlen( $q ) < 2 ) {
		return array();
	}
	if ( ! pcb_rem( 'zoek' . $ik, 60, 60 ) ) {
		return pcb_fout( 'Rustig aan. Wacht een minuutje.', 429 );
	}
	$uit = array();
	foreach ( $wpdb->get_results( $wpdb->prepare( 'SELECT b.*, c.soort, c.naam AS chatnaam, c.lid_a, c.lid_b FROM ' . pcb_t( 'berichten' ) . ' b JOIN ' . pcb_t( 'chats' ) . " c ON c.id = b.chat_id LEFT JOIN " . pcb_t( 'gelezen' ) . " g ON g.chat_id = b.chat_id AND g.user_id = %d WHERE b.status = 'live' AND b.id > COALESCE(g.wis, 0) AND b.tekst LIKE %s AND (c.soort <> 'prive' OR c.lid_a = %d OR c.lid_b = %d) ORDER BY b.id DESC LIMIT 60", $ik, '%' . $wpdb->esc_like( $q ) . '%', $ik, $ik ) ) as $b ) {
		// Laat het stukje rond het gezochte woord zien.
		$plek  = mb_stripos( $b->tekst, $q );
		$stuk  = $plek > 60 ? '…' . mb_substr( $b->tekst, $plek - 40 ) : $b->tekst;
		$uit[] = array(
			'id'    => (int) $b->id,
			'chat'  => (int) $b->chat_id,
			'waar'  => 'prive' === $b->soort ? pcb_naam( pcb_ander( $b ) ) : $b->chatnaam,
			'naam'  => pcb_naam( $b->user_id ),
			'tekst' => mb_strimwidth( preg_replace( '/\s+/u', ' ', $stuk ), 0, 160, '…' ),
			'tijd'  => (int) $b->tijd,
		);
	}
	return $uit;
} );

/* ---------- Foto's en bestanden van een chat ---------- */

pcb_route( 'GET', '/chat/(?P<id>\d+)/media', 'lid', function ( $r ) {
	global $wpdb;
	$c = pcb_chat( $r['id'] );
	if ( is_wp_error( $c ) ) {
		return $c;
	}
	$soort = 'pdf' === $r['soort'] ? 'pdf' : 'foto';
	$voor  = (int) $r['voor'] ? (int) $r['voor'] : PHP_INT_MAX;
	$rijen = $wpdb->get_results( $wpdb->prepare( 'SELECT m.*, b.user_id AS van, b.tijd AS geplaatst FROM ' . pcb_t( 'media' ) . ' m JOIN ' . pcb_t( 'berichten' ) . " b ON b.id = m.bericht_id WHERE b.chat_id = %d AND b.status = 'live' AND b.id > %d AND m.soort = %s AND m.id < %d ORDER BY m.id DESC LIMIT 61", $c->id, $c->wis, $soort, $voor ) );
	$uit   = array();
	foreach ( array_slice( $rijen, 0, 60 ) as $m ) {
		$uit[] = array( 'id' => (int) $m->id, 'bericht' => (int) $m->bericht_id, 'url' => pcb_media_url( $m ), 'naam' => $m->naam, 'van' => pcb_naam( $m->van ), 'tijd' => (int) $m->geplaatst );
	}
	return array( 'media' => $uit, 'meer' => count( $rijen ) > 60 );
} );

/* ---------- Doorsturen ---------- */

pcb_route( 'POST', '/bericht/(?P<id>\d+)/doorsturen', 'lid', function ( $r ) {
	global $wpdb;
	$ik = get_current_user_id();
	$b  = pcb_bericht( $r['id'] );
	if ( is_wp_error( $b ) ) {
		return $b;
	}
	// Wat een ander privé stuurt, blijft privé.
	if ( 'prive' === $b->chat->soort && (int) $b->user_id !== $ik ) {
		return pcb_fout( 'Privéberichten van een ander kun je niet doorsturen.', 403 );
	}
	if ( $b->poll ) {
		return pcb_fout( 'Een poll kun je niet doorsturen.' );
	}
	$c = pcb_chat( (int) $r['chat'] );
	if ( is_wp_error( $c ) ) {
		return $c;
	}
	$mag = pcb_mag_schrijven( $c );
	if ( true !== $mag ) {
		return pcb_fout( $mag, 403 );
	}
	if ( ! pcb_is_staf() && ! pcb_rem( 'bericht' . $ik, 20, 60 ) ) {
		return pcb_fout( 'Rustig aan. Wacht een minuutje.', 429 );
	}
	foreach ( array( pcb_tekst_mag( $b->tekst ), pcb_dosering_mag( $b->tekst, $c, ! empty( $r['toch'] ) ) ) as $ok ) {
		if ( is_wp_error( $ok ) ) {
			return $ok;
		}
	}
	// Eigen kopie van de bestanden, zodat ze blijven werken als het origineel wordt verwijderd.
	$basis = wp_get_upload_dir()['basedir'] . '/';
	$media = array();
	$nieuw = array();
	foreach ( $wpdb->get_results( $wpdb->prepare( 'SELECT * FROM ' . pcb_t( 'media' ) . ' WHERE bericht_id = %d ORDER BY id', $b->id ), ARRAY_A ) as $m ) {
		$pad = 'community/' . gmdate( 'Y/m' ) . '/' . strtolower( wp_generate_password( 24, false ) ) . '.' . pathinfo( $m['pad'], PATHINFO_EXTENSION );
		wp_mkdir_p( dirname( $basis . $pad ) );
		if ( ! @copy( $basis . $m['pad'], $basis . $pad ) ) {
			continue;
		}
		$m = array_merge( $m, array( 'pad' => $pad, 'user_id' => $ik, 'bericht_id' => 0, 'tijd' => pcb_ms() ) );
		unset( $m['id'] );
		$wpdb->insert( pcb_t( 'media' ), $m );
		$nieuw[] = (int) $wpdb->insert_id;
		$media[] = array( 'soort' => $m['soort'], 'url' => pcb_media_url( (object) $m ), 'naam' => $m['naam'], 'b' => (int) $m['breedte'], 'h' => (int) $m['hoogte'] );
	}
	if ( '' === $b->tekst && ! $media ) {
		return pcb_fout( 'Dit bericht kan niet worden doorgestuurd.' );
	}
	$id = pcb_plaats( array(
		'chat_id' => $c->id,
		'user_id' => $ik,
		'tekst'   => $b->tekst,
		'media'   => $media ? wp_json_encode( $media ) : '',
		'door'    => 'prive' === $b->chat->soort ? 'een eigen bericht' : $b->chat->naam,
	) );
	if ( ! $id ) {
		return pcb_fout( 'Doorsturen lukte niet. Probeer het opnieuw.', 500 );
	}
	foreach ( $nieuw as $mid ) {
		$wpdb->update( pcb_t( 'media' ), array( 'bericht_id' => $id ), array( 'id' => $mid ) );
	}
	return array( 'chat' => (int) $c->id );
} );

/* ---------- Wachtwoord vergeten met een code ---------- */

/** Beheerders en redacteuren houden de veiligere link; hun account kan meer dan alleen chatten. */
function pcb_herstel_met_code( $u ) {
	return ! pcb_is_staf( $u->ID ) && ! user_can( $u->ID, 'edit_posts' );
}

pcb_route( 'POST', '/herstel', 'gast', function ( $r ) {
	global $wpdb;
	$mail = strtolower( sanitize_email( (string) $r['email'] ) );
	$ww   = (string) $r['wachtwoord'];
	if ( ! pcb_rem( 'herstel' . pcb_ip(), 30, HOUR_IN_SECONDS ) ) {
		return pcb_fout( 'Te vaak geprobeerd. Wacht een uur.', 429 );
	}
	if ( strlen( $ww ) < 10 ) {
		return pcb_fout( 'Kies een wachtwoord van minstens 10 tekens.' );
	}
	// Eén poging tegelijk per adres, zodat gokken met veel verzoeken tegelijk niet kan.
	$slot = 'pcb_h_' . md5( $mail );
	if ( ! $wpdb->get_var( $wpdb->prepare( 'SELECT GET_LOCK(%s, 5)', $slot ) ) ) {
		return pcb_fout( 'Probeer het nog eens.', 429 );
	}
	$sleutel = 'pcb_herstel_' . md5( $mail );
	$stand   = get_transient( $sleutel );
	$goed    = is_array( $stand ) && $stand[1] < 5 && hash_equals( $stand[0], wp_hash( 'herstel' . $mail . preg_replace( '/\D/', '', (string) $r['code'] ) ) );
	$u       = $goed ? get_user_by( 'email', $mail ) : false;
	if ( $goed ) {
		delete_transient( $sleutel );
	} elseif ( is_array( $stand ) ) {
		$stand[1]++;
		set_transient( $sleutel, $stand, 20 * MINUTE_IN_SECONDS );
	}
	$wpdb->query( $wpdb->prepare( 'SELECT RELEASE_LOCK(%s)', $slot ) );
	if ( ! $u || ! pcb_herstel_met_code( $u ) ) {
		return pcb_fout( 'Deze code klopt niet of is verlopen.' );
	}
	wp_set_password( $ww, $u->ID ); // Logt meteen alle andere apparaten uit.
	WP_Session_Tokens::get_instance( $u->ID )->destroy_all();
	return array( 'ok' => 1 );
} );

/** Wachtwoord wijzigen terwijl je bent ingelogd. Andere apparaten worden uitgelogd. */
pcb_route( 'POST', '/wachtwoord', 'lid', function ( $r ) {
	$u = wp_get_current_user();
	if ( ! pcb_rem( 'ww' . $u->ID, 5, 600 ) ) {
		return pcb_fout( 'Te vaak geprobeerd. Wacht 10 minuten.', 429 );
	}
	$oud = (string) $r['oud'];
	if ( ! wp_check_password( $oud, $u->user_pass, $u->ID ) && ! wp_check_password( wp_slash( $oud ), $u->user_pass, $u->ID ) ) {
		return pcb_fout( 'Je huidige wachtwoord klopt niet.', 403 );
	}
	if ( strlen( (string) $r['nieuw'] ) < 10 ) {
		return pcb_fout( 'Kies een wachtwoord van minstens 10 tekens.' );
	}
	wp_set_password( (string) $r['nieuw'], $u->ID );
	WP_Session_Tokens::get_instance( $u->ID )->destroy_all();
	wp_set_auth_cookie( $u->ID, true );
	return array( 'ok' => 1 );
} );

/** Wie reageerde met welke emoji. */
pcb_route( 'GET', '/bericht/(?P<id>\d+)/reacties', 'lid', function ( $r ) {
	global $wpdb;
	$b = pcb_bericht( $r['id'] );
	if ( is_wp_error( $b ) ) {
		return $b;
	}
	$uit = array();
	foreach ( $wpdb->get_results( $wpdb->prepare( 'SELECT * FROM ' . pcb_t( 'emoji' ) . ' WHERE bericht_id = %d ORDER BY emoji LIMIT 200', $b->id ) ) as $e ) {
		$uit[] = array( 'lid' => pcb_lid( $e->user_id ), 'emoji' => $e->emoji );
	}
	return $uit;
} );

/* ---------- Provincie en uitleg ---------- */

pcb_route( 'POST', '/provincie', 'lid', function ( $r ) {
	$p = (string) $r['provincie'];
	update_user_meta( get_current_user_id(), 'pcb_provincie', in_array( $p, PCB_PROVINCIES, true ) ? $p : '' );
	return array( 'ok' => 1 );
} );

pcb_route( 'POST', '/uitleg-klaar', 'lid', function () {
	update_user_meta( get_current_user_id(), 'pcb_uitleg', 1 );
	return array( 'ok' => 1 );
} );

/* ---------- Volgorde van de lijst ---------- */

pcb_route( 'POST', '/chats/volgorde', 'baas', function ( $r ) {
	global $wpdb;
	foreach ( array_values( array_unique( array_map( 'intval', (array) $r['ids'] ) ) ) as $i => $id ) {
		$wpdb->query( $wpdb->prepare( 'UPDATE ' . pcb_t( 'chats' ) . " SET volgorde = %d WHERE id = %d AND soort <> 'prive'", $i, $id ) );
	}
	pcb_inst_bewaar( array( 'sorteer' => 'vast' === $r['sorteer'] ? 'vast' : 'nieuw' ) );
	pcb_puls( 0 );
	return array( 'ok' => 1 );
} );

/* ---------- Logboek ---------- */

function pcb_log( $wat, $over = 0, $extra = '' ) {
	global $wpdb;
	$wpdb->insert( pcb_t( 'log' ), array( 'wie' => get_current_user_id(), 'wat' => $wat, 'betreft' => (int) $over, 'extra' => mb_substr( $extra, 0, 120 ), 'tijd' => pcb_ms() ) );
}

pcb_route( 'GET', '/log', 'baas', function ( $r ) {
	global $wpdb;
	$teksten = array(
		'goedkeuren' => 'liet %s toe', 'afwijzen' => 'wees %s af', 'ban' => 'verbande %s', 'ban-wis' => 'verbande %s en wiste alle berichten', 'unban' => 'liet %s weer toe',
		'stil' => 'liet %s tijdelijk niet schrijven', 'stil-uit' => 'liet %s weer schrijven', 'mod' => 'maakte %s moderator', 'mod-weg' => 'maakte %s geen moderator meer',
		'profiel' => 'paste het profiel van %s aan', 'bericht-weg' => 'verwijderde een bericht van %s', 'klacht' => 'liet een gemeld bericht van %s staan',
		'groep' => 'maakte een groep', 'groep-weg' => 'verwijderde een groep', 'groep-pas' => 'paste een groep aan', 'inst' => 'paste de instellingen aan', 'link' => 'maakte een nieuwe uitnodigingslink',
	);
	$voor = (int) $r['voor'] ? (int) $r['voor'] : PHP_INT_MAX;
	$uit  = array();
	foreach ( $wpdb->get_results( $wpdb->prepare( 'SELECT * FROM ' . pcb_t( 'log' ) . ' WHERE id < %d ORDER BY id DESC LIMIT 50', $voor ) ) as $l ) {
		$zin   = isset( $teksten[ $l->wat ] ) ? $teksten[ $l->wat ] : $l->wat;
		$uit[] = array( 'id' => (int) $l->id, 'wie' => pcb_naam( $l->wie ), 'tekst' => str_replace( '%s', $l->betreft ? pcb_naam( $l->betreft ) : 'een oud-lid', $zin ), 'extra' => $l->extra, 'tijd' => (int) $l->tijd );
	}
	return $uit;
} );

/** Logboek na 90 dagen leegmaken. */
add_action( 'pcb_opruimen', function () {
	global $wpdb;
	$wpdb->query( $wpdb->prepare( 'DELETE FROM ' . pcb_t( 'log' ) . ' WHERE tijd < %d', pcb_ms() - 90 * DAY_IN_SECONDS * 1000 ) );
} );

/* ---------- Overzicht voor de baas ---------- */

function pcb_overzicht() {
	global $wpdb;
	$b    = pcb_t( 'berichten' );
	$week = pcb_ms() - WEEK_IN_SECONDS * 1000;
	$meta = function ( $sleutel, $vanaf ) use ( $wpdb ) {
		return (int) $wpdb->get_var( $wpdb->prepare( "SELECT COUNT(*) FROM {$wpdb->usermeta} WHERE meta_key = %s AND CAST(meta_value AS UNSIGNED) > %d", $sleutel, $vanaf ) );
	};
	$dagen = array();
	$nu    = new DateTime( 'today', wp_timezone() );
	for ( $i = 6; $i >= 0; $i-- ) {
		$van     = ( clone $nu )->modify( "-$i days" );
		$tot     = ( clone $van )->modify( '+1 day' );
		$dagen[] = array( 'dag' => $van->getTimestamp() * 1000, 'aantal' => (int) $wpdb->get_var( $wpdb->prepare( "SELECT COUNT(*) FROM $b WHERE status = 'live' AND tijd >= %d AND tijd < %d", $van->getTimestamp() * 1000, $tot->getTimestamp() * 1000 ) ) );
	}
	$druk = array();
	foreach ( $wpdb->get_results( $wpdb->prepare( 'SELECT c.naam, COUNT(*) n FROM ' . "$b b JOIN " . pcb_t( 'chats' ) . " c ON c.id = b.chat_id WHERE b.status = 'live' AND b.tijd > %d AND c.soort <> 'prive' GROUP BY c.id, c.naam ORDER BY n DESC LIMIT 5", $week ) ) as $d ) {
		$druk[] = array( 'naam' => $d->naam, 'aantal' => (int) $d->n );
	}
	return array(
		'nieuw'     => $meta( 'pcb_lid', time() - WEEK_IN_SECONDS ),
		'open'      => $meta( 'pcb_gezien', time() - WEEK_IN_SECONDS ),
		'meldingen' => (int) $wpdb->get_var( 'SELECT COUNT(DISTINCT user_id) FROM ' . pcb_t( 'push' ) ),
		'dagen'     => $dagen,
		'druk'      => $druk,
	);
}
