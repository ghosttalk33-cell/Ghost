<?php
/** Chats en berichten. */

defined( 'ABSPATH' ) || exit;

const PCB_EMOJI = array( '👍', '❤️', '😂', '🔥', '😮', '🙏' );

/** De chat, of een fout als deze bezoeker er niet in mag kijken. */
function pcb_chat( $id ) {
	global $wpdb;
	$c  = $wpdb->get_row( $wpdb->prepare( 'SELECT * FROM ' . pcb_t( 'chats' ) . ' WHERE id = %d', $id ) );
	$ik = get_current_user_id();
	if ( $c && 'prive' === $c->soort ) {
		$mag = pcb_is_lid() && in_array( $ik, array( (int) $c->lid_a, (int) $c->lid_b ), true );
	} else {
		$mag = $c && ( pcb_is_lid() || ( 'kanaal' === $c->soort && $c->openbaar ) );
	}
	if ( ! $mag ) {
		return pcb_fout( 'Deze chat bestaat niet of is alleen voor leden.', 404 );
	}
	// Tot en met dit bericht heeft dit lid het privégesprek voor zichzelf verwijderd.
	$c->wis = 'prive' === $c->soort ? (int) $wpdb->get_var( $wpdb->prepare( 'SELECT wis FROM ' . pcb_t( 'gelezen' ) . ' WHERE chat_id = %d AND user_id = %d', $c->id, $ik ) ) : 0;
	return $c;
}

function pcb_ander( $c ) {
	return get_current_user_id() === (int) $c->lid_a ? (int) $c->lid_b : (int) $c->lid_a;
}

/** true, of de reden waarom schrijven niet kan. */
function pcb_mag_schrijven( $c ) {
	$ik = get_current_user_id();
	if ( ! pcb_is_lid() ) {
		return 'Word lid om mee te praten.';
	}
	if ( pcb_is_gedempt( $ik ) ) {
		return 'Je kunt tijdelijk geen berichten sturen.';
	}
	if ( 'prive' === $c->soort ) {
		$ander = pcb_ander( $c );
		if ( ! get_user_meta( $ander, 'pcb_lid', true ) || 'ok' !== pcb_toegang( $ander ) ) {
			return 'Dit lid is er niet meer.';
		}
		if ( in_array( $ander, pcb_blokken( $ik ), true ) || in_array( $ik, pcb_blokken( $ander ), true ) ) {
			return 'Je kunt dit lid geen berichten sturen.';
		}
		if ( ! pcb_inst( 'dm' ) && ! pcb_is_staf() && ! pcb_is_staf( $ander ) ) {
			return 'Privéberichten staan uit.';
		}
		return true;
	}
	if ( pcb_is_staf() ) {
		return true;
	}
	if ( 'kanaal' === $c->soort ) {
		return 'Alleen beheerders plaatsen hier.';
	}
	return $c->dicht ? 'Deze groep is even gesloten.' : true;
}

function pcb_chat_uit( $c ) {
	$mag = pcb_mag_schrijven( $c );
	$uit = array(
		'id'           => (int) $c->id,
		'soort'        => $c->soort,
		'naam'         => $c->naam,
		'omschrijving' => $c->omschrijving,
		'icoon'        => $c->icoon,
		'map'          => $c->map,
		'openbaar'     => (int) $c->openbaar,
		'boven'        => (int) $c->boven,
		'dicht'        => (int) $c->dicht,
		'volgorde'     => (int) $c->volgorde,
		'schrijven'    => true === $mag,
		'waarom'       => true === $mag ? '' : $mag,
	);
	if ( 'prive' === $c->soort ) {
		$uit['ander'] = pcb_lid( pcb_ander( $c ) );
		$uit['naam']  = $uit['ander']['naam'];
	}
	return $uit;
}

/** Korte omschrijving voor lijst, citaat en melding. */
function pcb_kort( $b, $max = 90 ) {
	if ( 'weg' === $b->status ) {
		return 'Bericht verwijderd';
	}
	if ( '' !== $b->tekst ) {
		return mb_strimwidth( preg_replace( array( '/\*([^*\n]+)\*/u', '/\s+/u' ), array( '$1', ' ' ), $b->tekst ), 0, $max, '…' );
	}
	if ( '' !== $b->poll ) {
		$p = json_decode( $b->poll, true );
		return '📊 ' . mb_strimwidth( $p['vraag'], 0, $max, '…' );
	}
	$m     = json_decode( $b->media, true );
	$soort = $m ? $m[0]['soort'] : '';
	$tekst = array( 'foto' => '📷 Foto', 'video' => '🎬 Video', 'spraak' => '🎤 Spraakbericht', 'pdf' => '📄 Document', 'artikel' => '📰 Artikel' );
	return isset( $tekst[ $soort ] ) ? $tekst[ $soort ] : 'Bericht';
}

/** Databaserijen omzetten naar wat de app toont. */
function pcb_berichten_uit( $rijen ) {
	global $wpdb;
	if ( ! $rijen ) {
		return array();
	}
	$ik     = get_current_user_id();
	$ids    = implode( ',', array_map( 'intval', wp_list_pluck( $rijen, 'id' ) ) );
	$emoji  = array();
	$mijn   = array();
	foreach ( $wpdb->get_results( 'SELECT * FROM ' . pcb_t( 'emoji' ) . " WHERE bericht_id IN ($ids)" ) as $e ) {
		$emoji[ $e->bericht_id ][ $e->emoji ] = 1 + ( isset( $emoji[ $e->bericht_id ][ $e->emoji ] ) ? $emoji[ $e->bericht_id ][ $e->emoji ] : 0 );
		if ( (int) $e->user_id === $ik ) {
			$mijn[ $e->bericht_id ] = $e->emoji;
		}
	}
	$stem  = array();
	$mijns = array();
	foreach ( $wpdb->get_results( 'SELECT * FROM ' . pcb_t( 'stemmen' ) . " WHERE bericht_id IN ($ids)" ) as $s ) {
		$stem[ $s->bericht_id ][ $s->optie ] = 1 + ( isset( $stem[ $s->bericht_id ][ $s->optie ] ) ? $stem[ $s->bericht_id ][ $s->optie ] : 0 );
		if ( (int) $s->user_id === $ik ) {
			$mijns[ $s->bericht_id ] = (int) $s->optie;
		}
	}
	$citaat = array();
	$op     = array_filter( array_map( 'intval', wp_list_pluck( $rijen, 'antwoord_op' ) ) );
	if ( $op ) {
		foreach ( $wpdb->get_results( $wpdb->prepare( 'SELECT q.* FROM ' . pcb_t( 'berichten' ) . ' q LEFT JOIN ' . pcb_t( 'gelezen' ) . ' g ON g.chat_id = q.chat_id AND g.user_id = %d WHERE q.id > COALESCE(g.wis, 0) AND q.id IN (' . implode( ',', $op ) . ')', $ik ) ) as $q ) {
			$citaat[ $q->id ] = array( 'id' => (int) $q->id, 'naam' => pcb_naam( $q->user_id ), 'tekst' => pcb_kort( $q ) );
		}
	}

	$uit = array();
	foreach ( $rijen as $b ) {
		$r = array(
			'id'    => (int) $b->id,
			'chat'  => (int) $b->chat_id,
			'van'   => pcb_lid( $b->user_id ),
			'tijd'  => (int) $b->tijd,
			'weg'   => 'weg' === $b->status,
		);
		if ( ! $r['weg'] ) {
			$r['tekst']    = $b->tekst;
			$r['media']    = $b->media ? json_decode( $b->media, true ) : array();
			$r['bewerkt']  = (int) $b->bewerkt;
			$r['vast']     = (int) $b->vast;
			$r['door']     = $b->door;
			$r['noemt']    = $b->noemt ? array_map( 'pcb_lid', pcb_noemt_lijst( $b->noemt ) ) : array();
			$r['citaat']   = isset( $citaat[ $b->antwoord_op ] ) ? $citaat[ $b->antwoord_op ] : null;
			$r['emoji']    = isset( $emoji[ $b->id ] ) ? $emoji[ $b->id ] : new stdClass();
			$r['mijn']     = isset( $mijn[ $b->id ] ) ? $mijn[ $b->id ] : '';
			if ( $b->poll ) {
				$p     = json_decode( $b->poll, true );
				$telt  = isset( $stem[ $b->id ] ) ? $stem[ $b->id ] : array();
				$opt   = array();
				foreach ( $p['opties'] as $i => $o ) {
					$opt[] = array( 'tekst' => $o, 'aantal' => isset( $telt[ $i ] ) ? $telt[ $i ] : 0 );
				}
				$r['poll'] = array( 'vraag' => $p['vraag'], 'opties' => $opt, 'totaal' => array_sum( $telt ), 'mijn' => isset( $mijns[ $b->id ] ) ? $mijns[ $b->id ] : -1 );
			}
		}
		$uit[] = $r;
	}
	return $uit;
}

function pcb_raak( $b ) {
	global $wpdb;
	$wpdb->update( pcb_t( 'berichten' ), array( 'versie' => pcb_ms() ), array( 'id' => $b->id ) );
	pcb_puls( $b->chat_id, false );
}

/** Een bericht plus het recht om de chat te zien. */
function pcb_bericht( $id ) {
	global $wpdb;
	$b = $wpdb->get_row( $wpdb->prepare( 'SELECT * FROM ' . pcb_t( 'berichten' ) . " WHERE id = %d AND status = 'live'", $id ) );
	if ( ! $b ) {
		return pcb_fout( 'Dit bericht bestaat niet meer.', 404 );
	}
	$c = pcb_chat( $b->chat_id );
	if ( is_wp_error( $c ) ) {
		return $c;
	}
	if ( (int) $b->id <= $c->wis ) {
		return pcb_fout( 'Dit bericht bestaat niet meer.', 404 );
	}
	$b->chat = $c;
	return $b;
}

/* ---------- Chatlijst ---------- */

pcb_route( 'GET', '/chats', 'gast', function () {
	global $wpdb;
	pcb_plan_verstuur();
	$ik   = get_current_user_id();
	$lid  = pcb_is_lid();
	$t    = pcb_t( 'chats' );
	if ( $lid ) {
		$rijen = $wpdb->get_results( $wpdb->prepare( "SELECT c.* FROM $t c LEFT JOIN " . pcb_t( 'gelezen' ) . " g ON g.chat_id = c.id AND g.user_id = %d WHERE c.soort <> 'prive' OR ((c.lid_a = %d OR c.lid_b = %d) AND c.laatste_id > COALESCE(g.wis, 0))", $ik, $ik, $ik ) );
	} else {
		$rijen = $wpdb->get_results( "SELECT * FROM $t WHERE soort = 'kanaal' AND openbaar = 1" );
	}
	$laatst = array();
	$ids    = array_filter( array_map( 'intval', wp_list_pluck( $rijen, 'laatste_id' ) ) );
	if ( $ids ) {
		foreach ( $wpdb->get_results( 'SELECT * FROM ' . pcb_t( 'berichten' ) . ' WHERE id IN (' . implode( ',', $ids ) . ')' ) as $b ) {
			$laatst[ $b->id ] = $b;
		}
	}
	$stand = array();
	$nieuw = array();
	$noemt = array();
	if ( $lid && $rijen ) {
		foreach ( $wpdb->get_results( $wpdb->prepare( 'SELECT * FROM ' . pcb_t( 'gelezen' ) . ' WHERE user_id = %d', $ik ) ) as $g ) {
			$stand[ $g->chat_id ] = $g;
		}
		$cids = implode( ',', array_map( 'intval', wp_list_pluck( $rijen, 'id' ) ) );
		foreach ( $wpdb->get_results( $wpdb->prepare( 'SELECT b.chat_id, COUNT(*) n, SUM(b.noemt LIKE %s) m FROM ' . pcb_t( 'berichten' ) . ' b LEFT JOIN ' . pcb_t( 'gelezen' ) . " g ON g.chat_id = b.chat_id AND g.user_id = %d WHERE b.chat_id IN ($cids) AND b.status = 'live' AND b.user_id <> %d AND b.id > GREATEST(COALESCE(g.laatst, 0), COALESCE(g.wis, 0)) GROUP BY b.chat_id", '%,' . $ik . ',%', $ik, $ik ) ) as $n ) {
			$nieuw[ $n->chat_id ] = (int) $n->n;
			$noemt[ $n->chat_id ] = (int) $n->m;
		}
	}
	$uit = array();
	foreach ( $rijen as $c ) {
		$r             = pcb_chat_uit( $c );
		$b             = isset( $laatst[ $c->laatste_id ] ) ? $laatst[ $c->laatste_id ] : null;
		$r['laatst']   = $b ? array( 'id' => (int) $b->id, 'tekst' => pcb_kort( $b ), 'van' => 'prive' === $c->soort ? '' : pcb_naam( $b->user_id ), 'ik' => (int) $b->user_id === $ik, 'tijd' => (int) $b->tijd ) : null;
		$r['ongelezen'] = isset( $nieuw[ $c->id ] ) ? $nieuw[ $c->id ] : 0;
		$r['genoemd']  = isset( $noemt[ $c->id ] ) ? $noemt[ $c->id ] : 0;
		$r['gedempt']  = isset( $stand[ $c->id ] ) ? (int) $stand[ $c->id ]->gedempt : 0;
		$uit[]         = $r;
	}
	$vast = 'vast' === pcb_inst( 'sorteer' );
	usort( $uit, function ( $a, $b ) use ( $vast ) {
		if ( $a['boven'] !== $b['boven'] ) {
			return $b['boven'] - $a['boven'];
		}
		if ( $a['boven'] || ( $vast && 'prive' !== $a['soort'] && 'prive' !== $b['soort'] ) ) {
			return $a['volgorde'] - $b['volgorde'] ? $a['volgorde'] - $b['volgorde'] : $a['id'] - $b['id'];
		}
		if ( $vast && $a['soort'] !== $b['soort'] ) {
			return 'prive' === $a['soort'] ? -1 : 1; // Privé boven de groepen.
		}
		$ta = $a['laatst'] ? $a['laatst']['tijd'] : 0;
		$tb = $b['laatst'] ? $b['laatst']['tijd'] : 0;
		return $ta === $tb ? $a['volgorde'] - $b['volgorde'] : ( $ta < $tb ? 1 : -1 );
	} );
	return array( 'puls' => $lid ? pcb_puls_url( 'lijst' ) : '', 'chats' => $uit, 'beheer' => pcb_is_staf() ? pcb_beheer_aantal() : 0 );
} );

/* ---------- Eén chat ---------- */

pcb_route( 'GET', '/chat/(?P<id>\d+)', 'gast', function ( $r ) {
	global $wpdb;
	$c = pcb_chat( $r['id'] );
	if ( is_wp_error( $c ) ) {
		return $c;
	}
	$nu    = pcb_ms();
	$t     = pcb_t( 'berichten' );
	$voor  = (int) $r['voor'] ? (int) $r['voor'] : PHP_INT_MAX;
	$vanaf = (int) $r['vanaf'];
	if ( $vanaf ) { // Springen naar een ouder bericht: alles vanaf daar, tot wat al geladen is.
		$rijen = array_reverse( $wpdb->get_results( $wpdb->prepare( "SELECT * FROM $t WHERE chat_id = %d AND status <> 'gepland' AND id < %d AND id >= %d ORDER BY id DESC LIMIT 1000", $c->id, $voor, max( $vanaf, $c->wis + 1 ) ) ) );
		$meer  = true;
	} else {
		$rijen = $wpdb->get_results( $wpdb->prepare( "SELECT * FROM $t WHERE chat_id = %d AND status <> 'gepland' AND id < %d AND id > %d ORDER BY id DESC LIMIT 41", $c->id, $voor, $c->wis ) );
		$meer  = count( $rijen ) > 40;
		$rijen = array_reverse( array_slice( $rijen, 0, 40 ) );
	}
	$uit = array(
		'chat'      => pcb_chat_uit( $c ),
		'berichten' => pcb_berichten_uit( $rijen ),
		'meer'      => $meer,
		'nu'        => $nu,
	);
	if ( PHP_INT_MAX === $voor ) {
		$uit += pcb_chat_stand( $c );
	}
	return $uit;
} );

/** Namen van wie er nu typt, zonder jezelf. Staat een paar seconden in een transient, nooit in de database met berichten. */
function pcb_typt( $chat, $ik_typ = null ) {
	$sleutel = 'pcb_typt_' . (int) $chat;
	$ik      = get_current_user_id();
	$nu      = time();
	$lijst   = get_transient( $sleutel );
	$lijst   = array_filter( is_array( $lijst ) ? $lijst : array(), function ( $t ) use ( $nu ) {
		return $t > $nu - 7;
	} );
	if ( null !== $ik_typ ) {
		unset( $lijst[ $ik ] );
		if ( $ik_typ ) {
			$lijst[ $ik ] = $nu;
		}
		set_transient( $sleutel, $lijst, 30 );
	}
	unset( $lijst[ $ik ] );
	return array_map( 'pcb_naam', array_slice( array_keys( $lijst ), 0, 3 ) );
}

pcb_route( 'POST', '/chat/(?P<id>\d+)/typt', 'lid', function ( $r ) {
	$c = pcb_chat( $r['id'] );
	if ( is_wp_error( $c ) ) {
		return $c;
	}
	if ( true === pcb_mag_schrijven( $c ) ) {
		pcb_typt( $c->id, ! empty( $r['aan'] ) );
		pcb_puls( $c->id, false );
	}
	return array( 'ok' => 1 );
} );

/** Vastgezette berichten, en bij privé tot waar de ander heeft gelezen. */
function pcb_chat_stand( $c ) {
	global $wpdb;
	$vast = array();
	foreach ( $wpdb->get_results( $wpdb->prepare( 'SELECT * FROM ' . pcb_t( 'berichten' ) . " WHERE chat_id = %d AND vast = 1 AND status = 'live' AND id > %d ORDER BY id DESC LIMIT 10", $c->id, $c->wis ) ) as $b ) {
		$vast[] = array( 'id' => (int) $b->id, 'tekst' => pcb_kort( $b ) );
	}
	$uit = array( 'puls' => pcb_puls_url( 'chat' . $c->id ), 'vast' => $vast, 'typt' => pcb_is_lid() ? pcb_typt( $c->id ) : array() );
	if ( 'prive' === $c->soort ) {
		$uit['ander_las'] = (int) $wpdb->get_var( $wpdb->prepare( 'SELECT laatst FROM ' . pcb_t( 'gelezen' ) . ' WHERE chat_id = %d AND user_id = %d', $c->id, pcb_ander( $c ) ) );
	}
	return $uit;
}

/** Wijzigingen sinds de vorige keer: nieuw, bewerkt, verwijderd, emoji en stemmen. */
pcb_route( 'GET', '/chat/(?P<id>\d+)/nieuw', 'gast', function ( $r ) {
	global $wpdb;
	pcb_plan_verstuur();
	$c = pcb_chat( $r['id'] );
	if ( is_wp_error( $c ) ) {
		return $c;
	}
	$nu    = pcb_ms();
	$rijen = $wpdb->get_results( $wpdb->prepare( 'SELECT * FROM ' . pcb_t( 'berichten' ) . " WHERE chat_id = %d AND versie >= %d AND id > %d AND status <> 'gepland' ORDER BY id LIMIT 300", $c->id, max( 0, (int) $r['versie'] - 4000 ), $c->wis ) );
	return array(
		'chat'      => pcb_chat_uit( $c ),
		'berichten' => pcb_berichten_uit( $rijen ),
		'nu'        => $nu,
	) + pcb_chat_stand( $c );
} );

pcb_route( 'GET', '/chat/(?P<id>\d+)/zoek', 'gast', function ( $r ) {
	global $wpdb;
	$c = pcb_chat( $r['id'] );
	$q = pcb_regel( $r['q'], 60 );
	if ( is_wp_error( $c ) || mb_strlen( $q ) < 2 ) {
		return is_wp_error( $c ) ? $c : array();
	}
	$uit = array();
	foreach ( $wpdb->get_results( $wpdb->prepare( 'SELECT * FROM ' . pcb_t( 'berichten' ) . " WHERE chat_id = %d AND status = 'live' AND id > %d AND tekst LIKE %s ORDER BY id DESC LIMIT 50", $c->id, $c->wis, '%' . $wpdb->esc_like( $q ) . '%' ) ) as $b ) {
		$uit[] = array( 'id' => (int) $b->id, 'naam' => pcb_naam( $b->user_id ), 'tekst' => pcb_kort( $b, 160 ), 'tijd' => (int) $b->tijd );
	}
	return $uit;
} );

pcb_route( 'POST', '/chat/(?P<id>\d+)/gelezen', 'lid', function ( $r ) {
	global $wpdb;
	$c = pcb_chat( $r['id'] );
	if ( is_wp_error( $c ) ) {
		return $c;
	}
	$tot = min( (int) $r['tot'], (int) $c->laatste_id );
	$wpdb->query( $wpdb->prepare( 'INSERT INTO ' . pcb_t( 'gelezen' ) . ' (chat_id, user_id, laatst) VALUES (%d, %d, %d) ON DUPLICATE KEY UPDATE laatst = GREATEST(laatst, VALUES(laatst))', $c->id, get_current_user_id(), $tot ) );
	$wpdb->update( pcb_t( 'push' ), array( 'gemeld' => 0 ), array( 'user_id' => get_current_user_id() ) );
	if ( 'prive' === $c->soort ) {
		pcb_puls( $c->id, false ); // Blauwe vinkjes bij de ander.
	}
	return array( 'ok' => 1 );
} );

pcb_route( 'POST', '/chat/(?P<id>\d+)/dempen', 'lid', function ( $r ) {
	global $wpdb;
	$c = pcb_chat( $r['id'] );
	if ( is_wp_error( $c ) ) {
		return $c;
	}
	$aan = empty( $r['aan'] ) ? 0 : 1;
	$wpdb->query( $wpdb->prepare( 'INSERT INTO ' . pcb_t( 'gelezen' ) . ' (chat_id, user_id, laatst, gedempt) VALUES (%d, %d, %d, %d) ON DUPLICATE KEY UPDATE gedempt = VALUES(gedempt)', $c->id, get_current_user_id(), $c->laatste_id, $aan ) );
	return array( 'ok' => 1 );
} );

/** Privégesprek verwijderen, alleen voor jezelf. De ander houdt alles; bij een nieuw bericht komt de chat leeg terug. */
pcb_route( 'POST', '/chat/(?P<id>\d+)/wis', 'lid', function ( $r ) {
	global $wpdb;
	$c = pcb_chat( $r['id'] );
	if ( is_wp_error( $c ) ) {
		return $c;
	}
	if ( 'prive' !== $c->soort ) {
		return pcb_fout( 'Alleen een privégesprek kun je zo verwijderen.' );
	}
	// Tot het laatste bericht dat dit lid zag, zodat een bericht dat net binnenkomt niet ongezien verdwijnt.
	$tot = min( (int) $r['tot'], (int) $c->laatste_id );
	if ( $tot < 1 ) {
		return pcb_fout( 'Er is niets om te verwijderen.' );
	}
	$ok = $wpdb->query( $wpdb->prepare( 'INSERT INTO ' . pcb_t( 'gelezen' ) . ' (chat_id, user_id, wis) VALUES (%d, %d, %d) ON DUPLICATE KEY UPDATE wis = GREATEST(wis, VALUES(wis))', $c->id, get_current_user_id(), $tot ) );
	return false === $ok ? pcb_fout( 'Verwijderen lukte niet. Probeer het opnieuw.', 500 ) : array( 'ok' => 1 );
} );

pcb_route( 'POST', '/dm/(?P<id>\d+)', 'lid', function ( $r ) {
	global $wpdb;
	$ik    = get_current_user_id();
	$ander = (int) $r['id'];
	if ( $ander === $ik || ! get_user_meta( $ander, 'pcb_lid', true ) || 'ok' !== pcb_toegang( $ander ) ) {
		return pcb_fout( 'Dit lid bestaat niet meer.', 404 );
	}
	if ( ! pcb_inst( 'dm' ) && ! pcb_is_staf() && ! pcb_is_staf( $ander ) ) {
		return pcb_fout( 'Privéberichten staan uit.', 403 );
	}
	$a   = min( $ik, $ander );
	$b   = max( $ik, $ander );
	$t   = pcb_t( 'chats' );
	$vind = $wpdb->prepare( "SELECT id FROM $t WHERE soort = 'prive' AND lid_a = %d AND lid_b = %d ORDER BY id LIMIT 1", $a, $b );
	if ( ! $wpdb->get_var( $vind ) ) {
		$wpdb->insert( $t, array( 'soort' => 'prive', 'lid_a' => $a, 'lid_b' => $b ) );
	}
	return array( 'chat' => (int) $wpdb->get_var( $vind ) );
} );

/* ---------- Bericht plaatsen ---------- */

/** Bericht opslaan en meldingen klaarzetten. */
function pcb_plaats( $d ) {
	global $wpdb;
	$nu = pcb_ms();
	$d  = array_merge( array( 'noemt' => pcb_noemt( isset( $d['tekst'] ) ? $d['tekst'] : '' ), 'door' => '', 'media' => '', 'poll' => '', 'antwoord_op' => 0, 'status' => 'live', 'stil' => 0, 'tijd' => $nu, 'versie' => $nu ), $d );
	if ( ! $wpdb->insert( pcb_t( 'berichten' ), $d ) ) {
		return 0;
	}
	$id = (int) $wpdb->insert_id;
	if ( 'live' === $d['status'] ) {
		$wpdb->query( $wpdb->prepare( 'UPDATE ' . pcb_t( 'chats' ) . ' SET laatste_id = GREATEST(laatste_id, %d) WHERE id = %d', $id, $d['chat_id'] ) );
		pcb_puls( $d['chat_id'] );
		if ( ! $d['stil'] ) {
			pcb_push_klaar( $id );
		}
	}
	return $id;
}

/** Regels voor gewone leden: geen verboden woorden, en links alleen als de baas dat goedvindt. */
function pcb_tekst_mag( $tekst ) {
	if ( pcb_is_staf() ) {
		return true;
	}
	if ( ! pcb_inst( 'links' ) && preg_match( '~https?://|www\.|\b[a-z0-9-]+\.(nl|com|be|eu|net|org|shop|store|co|io|me|info|de|uk)\b~i', $tekst ) ) {
		return pcb_fout( 'Links plaatsen mag hier niet.' );
	}
	foreach ( preg_split( '/[\n,]+/', pcb_inst( 'woorden' ) ) as $w ) {
		$w = trim( $w );
		if ( '' !== $w && preg_match( '/(?<![\p{L}\p{N}])' . preg_quote( $w, '/' ) . '(?![\p{L}\p{N}])/iu', $tekst ) ) {
			return pcb_fout( 'Dit bericht bevat "' . $w . '". Dat mag hier niet.' );
		}
	}
	return true;
}

pcb_route( 'POST', '/chat/(?P<id>\d+)/bericht', 'lid', function ( $r ) {
	global $wpdb;
	$ik   = get_current_user_id();
	$staf = pcb_is_staf();
	$c    = pcb_chat( $r['id'] );
	if ( is_wp_error( $c ) ) {
		return $c;
	}
	$mag = pcb_mag_schrijven( $c );
	if ( true !== $mag ) {
		return pcb_fout( $mag, 403 );
	}
	if ( ! $staf && ! pcb_rem( 'bericht' . $ik, 20, 60 ) ) {
		return pcb_fout( 'Rustig aan. Wacht een minuutje.', 429 );
	}

	$tekst = pcb_tekst( $r['tekst'], $staf ? 20000 : 4000 );
	$poll  = '';
	$los   = $tekst;
	if ( is_array( $r['poll'] ) && 'prive' !== $c->soort ) {
		$vraag  = pcb_regel( isset( $r['poll']['vraag'] ) ? $r['poll']['vraag'] : '', 200 );
		$opties = array();
		foreach ( (array) ( isset( $r['poll']['opties'] ) ? $r['poll']['opties'] : array() ) as $o ) {
			$o = is_string( $o ) ? pcb_regel( $o, 100 ) : '';
			if ( '' !== $o && count( $opties ) < 8 ) {
				$opties[] = $o;
			}
		}
		if ( '' === $vraag || count( $opties ) < 2 ) {
			return pcb_fout( 'Een poll heeft een vraag en minstens 2 antwoorden nodig.' );
		}
		$poll = wp_json_encode( array( 'vraag' => $vraag, 'opties' => $opties ) );
		$los .= "\n" . $vraag . "\n" . implode( "\n", $opties );
	}
	$ok = pcb_tekst_mag( $los );
	if ( is_wp_error( $ok ) ) {
		return $ok;
	}
	$ok = pcb_dosering_mag( $los, $c, ! empty( $r['toch'] ) );
	if ( is_wp_error( $ok ) ) {
		return $ok;
	}

	$media = array();
	$mids  = array_slice( array_unique( array_filter( array_map( 'intval', (array) $r['media'] ) ) ), 0, 10 );
	foreach ( $mids as $mid ) {
		$m = $wpdb->get_row( $wpdb->prepare( 'SELECT * FROM ' . pcb_t( 'media' ) . ' WHERE id = %d AND user_id = %d AND bericht_id = 0', $mid, $ik ) );
		if ( ! $m ) {
			return pcb_fout( 'Een bestand is niet goed aangekomen. Voeg het opnieuw toe.' );
		}
		$media[] = array( 'soort' => $m->soort, 'url' => pcb_media_url( $m ), 'naam' => $m->naam, 'b' => (int) $m->breedte, 'h' => (int) $m->hoogte );
	}
	if ( '' === $tekst && ! $media && ! $poll ) {
		return pcb_fout( 'Je bericht is leeg.' );
	}

	$op = (int) $r['antwoord_op'];
	if ( $op && ! $wpdb->get_var( $wpdb->prepare( 'SELECT id FROM ' . pcb_t( 'berichten' ) . " WHERE id = %d AND chat_id = %d AND status = 'live'", $op, $c->id ) ) ) {
		$op = 0;
	}
	$d    = array(
		'chat_id'     => $c->id,
		'user_id'     => $ik,
		'tekst'       => $tekst,
		'media'       => $media ? wp_json_encode( $media ) : '',
		'poll'        => $poll,
		'antwoord_op' => $op,
		'stil'        => $staf && ! empty( $r['stil'] ) ? 1 : 0,
	);
	$plan = (int) $r['plan'];
	if ( $staf && $plan && 'prive' !== $c->soort ) {
		if ( $plan < pcb_ms() + 30000 ) {
			return pcb_fout( 'Kies een moment in de toekomst.' );
		}
		$d['status'] = 'gepland';
		$d['tijd']   = $plan;
		wp_schedule_single_event( (int) ( $plan / 1000 ) + 5, 'pcb_plan', array( $plan ) );
	}
	$id = pcb_plaats( $d );
	if ( ! $id ) {
		return pcb_fout( 'Opslaan lukte niet. Probeer het opnieuw.', 500 );
	}
	foreach ( $mids as $mid ) {
		$wpdb->update( pcb_t( 'media' ), array( 'bericht_id' => $id ), array( 'id' => $mid ) );
	}
	if ( isset( $d['status'] ) ) {
		return array( 'gepland' => 1 );
	}
	return array( 'bericht' => pcb_berichten_uit( $wpdb->get_results( $wpdb->prepare( 'SELECT * FROM ' . pcb_t( 'berichten' ) . ' WHERE id = %d', $id ) ) )[0] );
} );

/** Geplande berichten waarvan de tijd om is. Ze krijgen een nieuw nummer, zodat ze onderaan komen. */
function pcb_plan_verstuur() {
	global $wpdb;
	$t = pcb_t( 'berichten' );
	foreach ( $wpdb->get_results( $wpdb->prepare( "SELECT * FROM $t WHERE status = 'gepland' AND tijd <= %d ORDER BY tijd LIMIT 10", pcb_ms() ), ARRAY_A ) as $b ) {
		$oud = $b['id'];
		// Alleen wie de rij echt weghaalt plaatst hem, zodat hij nooit dubbel verschijnt.
		if ( ! $wpdb->delete( $t, array( 'id' => $oud, 'status' => 'gepland' ) ) ) {
			continue;
		}
		unset( $b['id'], $b['tijd'], $b['versie'] );
		$b['status'] = 'live';
		$nieuw       = pcb_plaats( $b );
		$wpdb->update( pcb_t( 'media' ), array( 'bericht_id' => $nieuw ), array( 'bericht_id' => $oud ) );
	}
}
add_action( 'pcb_plan', 'pcb_plan_verstuur' );

/* ---------- Iets doen met een bericht ---------- */

pcb_route( 'POST', '/bericht/(?P<id>\d+)/bewerk', 'lid', function ( $r ) {
	global $wpdb;
	$b = pcb_bericht( $r['id'] );
	if ( is_wp_error( $b ) ) {
		return $b;
	}
	$mag = pcb_mag_schrijven( $b->chat );
	if ( (int) $b->user_id !== get_current_user_id() || true !== $mag ) {
		return pcb_fout( 'Je kunt dit bericht niet bewerken.', 403 );
	}
	$tekst = pcb_tekst( $r['tekst'], pcb_is_staf() ? 20000 : 4000 );
	if ( '' === $tekst && ! $b->media && ! $b->poll ) {
		return pcb_fout( 'Je bericht is leeg.' );
	}
	$ok = pcb_tekst_mag( $tekst );
	if ( is_wp_error( $ok ) ) {
		return $ok;
	}
	$ok = pcb_dosering_mag( $tekst, $b->chat, ! empty( $r['toch'] ) );
	if ( is_wp_error( $ok ) ) {
		return $ok;
	}
	$wpdb->update( pcb_t( 'berichten' ), array( 'tekst' => $tekst, 'noemt' => pcb_noemt( $tekst ), 'bewerkt' => 1, 'versie' => pcb_ms() ), array( 'id' => $b->id ) );
	pcb_puls( $b->chat_id );
	return array( 'ok' => 1 );
} );

/** Inhoud en bestanden wissen; de plek blijft staan als "verwijderd". */
function pcb_bericht_weg( $b ) {
	global $wpdb;
	foreach ( $wpdb->get_results( $wpdb->prepare( 'SELECT * FROM ' . pcb_t( 'media' ) . ' WHERE bericht_id = %d', $b->id ) ) as $m ) {
		pcb_media_weg( $m );
	}
	$wpdb->delete( pcb_t( 'emoji' ), array( 'bericht_id' => $b->id ) );
	$wpdb->delete( pcb_t( 'stemmen' ), array( 'bericht_id' => $b->id ) );
	$wpdb->delete( pcb_t( 'rapporten' ), array( 'bericht_id' => $b->id ) );
	if ( 'gepland' === $b->status ) {
		$wpdb->delete( pcb_t( 'berichten' ), array( 'id' => $b->id ) );
		return;
	}
	$wpdb->update( pcb_t( 'berichten' ), array( 'tekst' => '', 'media' => '', 'poll' => '', 'noemt' => '', 'door' => '', 'vast' => 0, 'status' => 'weg', 'versie' => pcb_ms() ), array( 'id' => $b->id ) );
	pcb_puls( $b->chat_id );
}

pcb_route( 'POST', '/bericht/(?P<id>\d+)/weg', 'lid', function ( $r ) {
	global $wpdb;
	$staf = pcb_is_staf();
	// Een beheerder verwijdert ook gemelde privéberichten en geplande berichten.
	$b = $wpdb->get_row( $wpdb->prepare( 'SELECT * FROM ' . pcb_t( 'berichten' ) . " WHERE id = %d AND status <> 'weg'", $r['id'] ) );
	if ( ! $b || ( ! $staf && (int) $b->user_id !== get_current_user_id() ) ) {
		return pcb_fout( 'Je kunt dit bericht niet verwijderen.', 403 );
	}
	if ( pcb_is_baas( $b->user_id ) && ! pcb_is_baas() ) {
		return pcb_fout( 'Berichten van de baas kun je niet verwijderen.', 403 );
	}
	if ( is_wp_error( pcb_chat( $b->chat_id ) ) && ! $wpdb->get_var( $wpdb->prepare( 'SELECT id FROM ' . pcb_t( 'rapporten' ) . ' WHERE bericht_id = %d', $b->id ) ) ) {
		return pcb_fout( 'Je kunt dit bericht niet verwijderen.', 403 );
	}
	pcb_bericht_weg( $b );
	if ( (int) $b->user_id !== get_current_user_id() ) {
		pcb_log( 'bericht-weg', $b->user_id, (string) $wpdb->get_var( $wpdb->prepare( 'SELECT naam FROM ' . pcb_t( 'chats' ) . ' WHERE id = %d', $b->chat_id ) ) );
	}
	return array( 'ok' => 1 );
} );

pcb_route( 'POST', '/bericht/(?P<id>\d+)/vast', 'staf', function ( $r ) {
	global $wpdb;
	$b = pcb_bericht( $r['id'] );
	if ( is_wp_error( $b ) ) {
		return $b;
	}
	$wpdb->update( pcb_t( 'berichten' ), array( 'vast' => empty( $r['aan'] ) ? 0 : 1, 'versie' => pcb_ms() ), array( 'id' => $b->id ) );
	pcb_puls( $b->chat_id, false );
	return array( 'ok' => 1 );
} );

pcb_route( 'POST', '/bericht/(?P<id>\d+)/emoji', 'lid', function ( $r ) {
	global $wpdb;
	$b = pcb_bericht( $r['id'] );
	if ( is_wp_error( $b ) ) {
		return $b;
	}
	$ik = get_current_user_id();
	if ( '' === (string) $r['emoji'] ) {
		$wpdb->delete( pcb_t( 'emoji' ), array( 'bericht_id' => $b->id, 'user_id' => $ik ) );
	} elseif ( in_array( $r['emoji'], PCB_EMOJI, true ) ) {
		$wpdb->replace( pcb_t( 'emoji' ), array( 'bericht_id' => $b->id, 'user_id' => $ik, 'emoji' => $r['emoji'] ) );
	}
	pcb_raak( $b );
	return array( 'ok' => 1 );
} );

pcb_route( 'POST', '/bericht/(?P<id>\d+)/stem', 'lid', function ( $r ) {
	global $wpdb;
	$b = pcb_bericht( $r['id'] );
	if ( is_wp_error( $b ) ) {
		return $b;
	}
	$p = $b->poll ? json_decode( $b->poll, true ) : null;
	$o = (int) $r['optie'];
	if ( ! $p || ! isset( $p['opties'][ $o ] ) ) {
		return pcb_fout( 'Dit antwoord bestaat niet.' );
	}
	$wpdb->replace( pcb_t( 'stemmen' ), array( 'bericht_id' => $b->id, 'user_id' => get_current_user_id(), 'optie' => $o ) );
	pcb_raak( $b );
	return array( 'ok' => 1 );
} );

/** Hoeveel leden een bericht hebben gezien. */
pcb_route( 'GET', '/bericht/(?P<id>\d+)/info', 'lid', function ( $r ) {
	global $wpdb;
	$b = pcb_bericht( $r['id'] );
	if ( is_wp_error( $b ) ) {
		return $b;
	}
	if ( (int) $b->user_id !== get_current_user_id() && ! pcb_is_staf() ) {
		return pcb_fout( 'Dit kun je alleen bij je eigen berichten zien.', 403 );
	}
	return array( 'gezien' => (int) $wpdb->get_var( $wpdb->prepare( 'SELECT COUNT(*) FROM ' . pcb_t( 'gelezen' ) . ' WHERE chat_id = %d AND laatst >= %d AND user_id <> %d', $b->chat_id, $b->id, $b->user_id ) ) );
} );

pcb_route( 'POST', '/bericht/(?P<id>\d+)/rapport', 'lid', function ( $r ) {
	global $wpdb;
	$b  = pcb_bericht( $r['id'] );
	$ik = get_current_user_id();
	if ( is_wp_error( $b ) ) {
		return $b;
	}
	if ( ! pcb_rem( 'rapport' . $ik, 10, HOUR_IN_SECONDS ) ) {
		return pcb_fout( 'Je hebt al veel gemeld. Wacht een uur.', 429 );
	}
	$wpdb->insert( pcb_t( 'rapporten' ), array( 'bericht_id' => $b->id, 'user_id' => $ik, 'reden' => pcb_regel( $r['reden'], 300 ), 'tijd' => pcb_ms() ) );
	pcb_mail_baas( 'rapport', 'Er is een bericht gemeld.' );
	pcb_push_staf( 'Bericht gemeld', pcb_naam( $ik ) . ' meldde een bericht. Tik om te kijken.' );
	pcb_puls( 0 );
	return array( 'ok' => 1 );
} );

/* ---------- Bestanden ---------- */

function pcb_media_url( $m ) {
	global $wpdb;
	if ( ! is_object( $m ) ) {
		$m = $wpdb->get_row( $wpdb->prepare( 'SELECT * FROM ' . pcb_t( 'media' ) . ' WHERE id = %d', $m ) );
	}
	return $m ? wp_get_upload_dir()['baseurl'] . '/' . $m->pad : '';
}

function pcb_media_weg( $m ) {
	global $wpdb;
	if ( $m ) {
		$bestand = wp_get_upload_dir()['basedir'] . '/' . $m->pad;
		if ( is_file( $bestand ) ) {
			wp_delete_file( $bestand );
		}
		$wpdb->delete( pcb_t( 'media' ), array( 'id' => $m->id ) );
	}
}

/** Foto opnieuw opslaan als JPEG: kleiner, en zonder locatiegegevens of verstopte code. */
function pcb_foto( $bron, $doel ) {
	$maat = @getimagesize( $bron );
	if ( ! $maat || $maat[0] * $maat[1] > 40000000 || ! function_exists( 'imagecreatefromstring' ) ) {
		return false;
	}
	wp_raise_memory_limit( 'image' );
	$in = @imagecreatefromstring( file_get_contents( $bron ) );
	if ( ! $in ) {
		return false;
	}
	$schaal = min( 1, 1600 / max( $maat[0], $maat[1] ) );
	$b      = max( 1, (int) round( $maat[0] * $schaal ) );
	$h      = max( 1, (int) round( $maat[1] * $schaal ) );
	$uit    = imagecreatetruecolor( $b, $h );
	imagefill( $uit, 0, 0, imagecolorallocate( $uit, 255, 255, 255 ) );
	imagecopyresampled( $uit, $in, 0, 0, 0, 0, $b, $h, $maat[0], $maat[1] );
	return imagejpeg( $uit, $doel, 84 ) ? array( $b, $h ) : false;
}

pcb_route( 'POST', '/upload', 'lid', function ( $r ) {
	global $wpdb;
	$ik   = get_current_user_id();
	$staf = pcb_is_staf();
	$best = $r->get_file_params();
	$f    = isset( $best['bestand'] ) ? $best['bestand'] : null;
	if ( ! $f || ! empty( $f['error'] ) || ! is_uploaded_file( $f['tmp_name'] ) ) {
		return pcb_fout( 'Uploaden lukte niet. Misschien is het bestand te groot.' );
	}
	if ( pcb_is_gedempt( $ik ) || ( ! $staf && ! pcb_rem( 'upload' . $ik, 40, HOUR_IN_SECONDS ) ) ) {
		return pcb_fout( 'Je kunt nu even geen bestanden sturen.', 429 );
	}
	$mime   = (string) ( new finfo( FILEINFO_MIME_TYPE ) )->file( $f['tmp_name'] );
	$spraak = ! empty( $r['spraak'] );
	if ( $spraak && ! preg_match( '~^(audio|video)/(webm|mp4|ogg|x-m4a)$~', $mime ) ) {
		// Niet elke server herkent opnames van telefoons. Kijk dan zelf naar de eerste bytes.
		$begin = (string) file_get_contents( $f['tmp_name'], false, null, 0, 12 );
		if ( "\x1A\x45\xDF\xA3" === substr( $begin, 0, 4 ) ) {
			$mime = 'audio/webm';
		} elseif ( 'OggS' === substr( $begin, 0, 4 ) ) {
			$mime = 'audio/ogg';
		} elseif ( 'ftyp' === substr( $begin, 4, 4 ) ) {
			$mime = 'audio/mp4';
		}
	}
	$types  = array(
		'image/jpeg'      => array( 'foto', 'jpg' ),
		'image/png'       => array( 'foto', 'jpg' ),
		'image/webp'      => array( 'foto', 'jpg' ),
		'image/gif'       => array( 'foto', 'jpg' ),
		'application/pdf' => array( 'pdf', 'pdf' ),
		'video/mp4'       => array( 'video', 'mp4' ),
		'video/quicktime' => array( 'video', 'mov' ),
		'video/webm'      => array( 'video', 'webm' ),
		'audio/webm'      => array( 'spraak', 'webm' ),
		'audio/mp4'       => array( 'spraak', 'm4a' ),
		'audio/x-m4a'     => array( 'spraak', 'm4a' ),
		'audio/ogg'       => array( 'spraak', 'ogg' ),
		'application/ogg' => array( 'spraak', 'ogg' ),
	);
	if ( ! isset( $types[ $mime ] ) ) {
		return pcb_fout( 'Dit soort bestand kan niet. Wel: foto, PDF, video en spraak.' );
	}
	list( $soort, $ext ) = $types[ $mime ];
	if ( $spraak && 'video' === $soort ) {
		$soort = 'spraak'; // Een geluidsopname zit in hetzelfde soort bestand als video.
		$ext   = 'mp4' === $ext ? 'm4a' : $ext;
	}
	if ( 'video' === $soort && ! $staf ) {
		return pcb_fout( 'Alleen beheerders kunnen video plaatsen.', 403 );
	}
	if ( ! $staf && $f['size'] > 12 * MB_IN_BYTES ) {
		return pcb_fout( 'Dit bestand is te groot (maximaal 12 MB).' );
	}

	$map  = wp_get_upload_dir();
	$rel  = 'community/' . gmdate( 'Y/m' );
	if ( ! wp_mkdir_p( $map['basedir'] . '/' . $rel ) && ! pcb_is_map( $map['basedir'] . '/' . $rel ) ) {
		return pcb_fout( 'De uploadmap is niet beschrijfbaar.', 500 );
	}
	foreach ( array( 'community', 'community/' . gmdate( 'Y' ), $rel ) as $d ) {
		if ( ! file_exists( $map['basedir'] . "/$d/index.html" ) ) {
			file_put_contents( $map['basedir'] . "/$d/index.html", '' );
		}
	}
	$pad  = $rel . '/' . bin2hex( random_bytes( 16 ) ) . '.' . $ext;
	$doel = $map['basedir'] . '/' . $pad;
	$maat = array( 0, 0 );
	if ( 'foto' === $soort ) {
		$maat = pcb_foto( $f['tmp_name'], $doel );
		if ( ! $maat ) {
			return pcb_fout( 'Deze foto kan niet worden gelezen.' );
		}
	} elseif ( ! move_uploaded_file( $f['tmp_name'], $doel ) ) {
		return pcb_fout( 'Opslaan lukte niet.', 500 );
	}
	@chmod( $doel, 0644 );
	$naam = 'pdf' === $soort ? pcb_regel( sanitize_file_name( $f['name'] ), 120 ) : '';
	$wpdb->insert( pcb_t( 'media' ), array( 'user_id' => $ik, 'soort' => $soort, 'pad' => $pad, 'naam' => $naam, 'breedte' => $maat[0], 'hoogte' => $maat[1], 'tijd' => pcb_ms() ) );
	return array( 'id' => (int) $wpdb->insert_id, 'soort' => $soort, 'url' => $map['baseurl'] . '/' . $pad, 'naam' => $naam );
} );

/* ---------- Nieuw artikel op de website automatisch delen (staat standaard uit) ---------- */

add_action( 'transition_post_status', function ( $nieuw, $oud, $post ) {
	global $wpdb;
	if ( 'publish' !== $nieuw || 'publish' === $oud || 'post' !== $post->post_type || ! pcb_inst( 'artikelen' ) || get_post_meta( $post->ID, '_pcb_gedeeld', true ) ) {
		return;
	}
	$chat = $wpdb->get_var( 'SELECT id FROM ' . pcb_t( 'chats' ) . " WHERE soort = 'kanaal' ORDER BY volgorde, id LIMIT 1" );
	if ( ! $chat ) {
		return;
	}
	update_post_meta( $post->ID, '_pcb_gedeeld', 1 );
	pcb_plaats( array(
		'chat_id' => $chat,
		'user_id' => $post->post_author,
		'tekst'   => html_entity_decode( wp_strip_all_tags( get_the_title( $post ) ), ENT_QUOTES, 'UTF-8' ) . "\n" . get_permalink( $post ),
	) );
}, 10, 3 );
