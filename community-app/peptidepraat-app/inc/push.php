<?php
/**
 * Pushmeldingen (Web Push met VAPID), zonder externe dienst of bibliotheek.
 * De push zelf bevat geen inhoud; de app haalt de tekst daarna op bij je eigen website.
 */

defined( 'ABSPATH' ) || exit;

function pcb_b64( $t ) {
	return rtrim( strtr( base64_encode( $t ), '+/', '-_' ), '=' );
}

/** Sleutelpaar, eenmalig gemaakt. */
function pcb_push_sleutels() {
	$s = get_option( 'pcb_push_sleutels' );
	if ( is_array( $s ) ) {
		return $s;
	}
	if ( ! function_exists( 'openssl_pkey_new' ) ) {
		return null;
	}
	$k = @openssl_pkey_new( array( 'curve_name' => 'prime256v1', 'private_key_type' => OPENSSL_KEYTYPE_EC ) );
	if ( ! $k || ! @openssl_pkey_export( $k, $pem ) ) {
		return null;
	}
	$ec = openssl_pkey_get_details( $k )['ec'];
	$s  = array(
		'pem'     => $pem,
		'publiek' => pcb_b64( "\x04" . str_pad( $ec['x'], 32, "\0", STR_PAD_LEFT ) . str_pad( $ec['y'], 32, "\0", STR_PAD_LEFT ) ),
	);
	add_option( 'pcb_push_sleutels', $s, '', 'no' );
	return $s;
}

function pcb_push_publiek() {
	$s = pcb_push_sleutels();
	return $s ? $s['publiek'] : '';
}

/** Ondertekend bewijs dat de push van deze website komt. */
function pcb_push_bewijs( $endpoint ) {
	static $cache = array();
	$u   = wp_parse_url( $endpoint );
	$aud = $u['scheme'] . '://' . $u['host'];
	if ( ! isset( $cache[ $aud ] ) ) {
		$s    = pcb_push_sleutels();
		$deel = pcb_b64( '{"typ":"JWT","alg":"ES256"}' ) . '.' . pcb_b64( wp_json_encode( array( 'aud' => $aud, 'exp' => time() + 12 * HOUR_IN_SECONDS, 'sub' => home_url( '/', 'https' ) ), JSON_UNESCAPED_SLASHES ) );
		openssl_sign( $deel, $der, $s['pem'], OPENSSL_ALGO_SHA256 );
		// DER-handtekening omzetten naar twee getallen van 32 bytes.
		$rl  = ord( $der[3] );
		$r   = substr( $der, 4, $rl );
		$sig = substr( $der, 6 + $rl, ord( $der[ 5 + $rl ] ) );
		$raw = str_pad( ltrim( $r, "\0" ), 32, "\0", STR_PAD_LEFT ) . str_pad( ltrim( $sig, "\0" ), 32, "\0", STR_PAD_LEFT );
		$cache[ $aud ] = 'vapid t=' . $deel . '.' . pcb_b64( $raw ) . ', k=' . $s['publiek'];
	}
	return $cache[ $aud ];
}

/** Alleen echte pushdiensten van browsers, zodat niemand de server ergens anders heen stuurt. */
function pcb_push_adres_ok( $e ) {
	$u = wp_parse_url( $e );
	if ( ! $u || empty( $u['host'] ) || 'https' !== ( isset( $u['scheme'] ) ? $u['scheme'] : '' ) || isset( $u['port'] ) || isset( $u['user'] ) || strlen( $e ) > 1000 ) {
		return false;
	}
	return (bool) preg_match( '/^(fcm\.googleapis\.com|([a-z0-9-]+\.)*push\.services\.mozilla\.com|([a-z0-9-]+\.)*push\.apple\.com|([a-z0-9-]+\.)*notify\.windows\.com)$/i', $u['host'] );
}

pcb_route( 'POST', '/push', 'bekend', function ( $r ) {
	global $wpdb;
	$e = (string) $r['endpoint'];
	if ( ! pcb_push_adres_ok( $e ) ) {
		return pcb_fout( 'Deze browser ondersteunt geen meldingen.' );
	}
	$wpdb->replace( pcb_t( 'push' ), array( 'user_id' => get_current_user_id(), 'hash' => hash( 'sha256', $e ), 'endpoint' => $e ) );
	return array( 'ok' => 1 );
} );

pcb_route( 'POST', '/push-uit', 'gast', function ( $r ) {
	global $wpdb;
	if ( is_user_logged_in() ) {
		$wpdb->delete( pcb_t( 'push' ), array( 'hash' => hash( 'sha256', (string) $r['endpoint'] ), 'user_id' => get_current_user_id() ) );
	}
	return array( 'ok' => 1 );
} );

/** Zet het versturen op de achtergrond klaar, zodat plaatsen snel blijft. */
function pcb_push_klaar( $bericht ) {
	global $wpdb;
	if ( pcb_push_publiek() && $wpdb->get_var( 'SELECT id FROM ' . pcb_t( 'push' ) . ' LIMIT 1' ) ) {
		wp_schedule_single_event( time(), 'pcb_push', array( (int) $bericht, 0 ) );
		add_action( 'shutdown', function () use ( $bericht ) {
			// Kan de server het antwoord alvast afronden, verstuur dan meteen. Anders via WP-Cron.
			if ( function_exists( 'fastcgi_finish_request' ) && fastcgi_finish_request() ) {
				wp_clear_scheduled_hook( 'pcb_push', array( (int) $bericht, 0 ) );
				ignore_user_abort( true );
				do_action( 'pcb_push', (int) $bericht, 0 );
			}
			spawn_cron();
		} );
	}
}

/** Eén lege push. Geeft de antwoordcode van de pushdienst; verlopen adressen worden opgeruimd. */
function pcb_push_stuur( $s ) {
	global $wpdb;
	$a    = wp_safe_remote_post( $s->endpoint, array(
		'timeout'     => 6,
		'redirection' => 0,
		'headers'     => array( 'Authorization' => pcb_push_bewijs( $s->endpoint ), 'TTL' => '86400', 'Urgency' => 'high', 'Content-Length' => '0' ),
	) );
	$code = (int) wp_remote_retrieve_response_code( $a );
	if ( 404 === $code || 410 === $code ) {
		$wpdb->delete( pcb_t( 'push' ), array( 'id' => $s->id ) );
	} elseif ( $code >= 200 && $code < 300 ) {
		$wpdb->update( pcb_t( 'push' ), array( 'gemeld' => pcb_ms() ), array( 'id' => $s->id ) );
	}
	return $code;
}

/** Een push met een eigen tekst. Die wacht op de server tot dit apparaat hem ophaalt. */
function pcb_push_eigen( $s, $melding ) {
	global $wpdb;
	$wpdb->update( pcb_t( 'push' ), array( 'wacht' => wp_json_encode( $melding + array( 'tijd' => pcb_ms() ), JSON_UNESCAPED_UNICODE ) ), array( 'id' => $s->id ) );
	return pcb_push_stuur( $s );
}

/** Eigen melding aan één of meer leden, verstuurd nadat de app antwoord heeft. */
function pcb_push_lid( $ids, $titel, $tekst, $pad ) {
	global $wpdb;
	$ids = array_filter( array_map( 'intval', (array) $ids ) );
	if ( ! $ids || ! pcb_push_publiek() ) {
		return;
	}
	$subs = $wpdb->get_results( 'SELECT * FROM ' . pcb_t( 'push' ) . ' WHERE user_id IN (' . implode( ',', $ids ) . ') ORDER BY id DESC LIMIT 20' );
	if ( ! $subs ) {
		return;
	}
	$melding = array( 'titel' => $titel, 'tekst' => mb_strimwidth( $tekst, 0, 160, '…' ), 'chat' => 0, 'pad' => $pad );
	add_action( 'shutdown', function () use ( $subs, $melding ) {
		if ( function_exists( 'fastcgi_finish_request' ) ) {
			fastcgi_finish_request();
		}
		ignore_user_abort( true );
		foreach ( $subs as $s ) {
			pcb_push_eigen( $s, $melding );
		}
	} );
}

/** Melding voor de baas en de moderators, behalve voor wie het zelf doet. */
function pcb_push_staf( $titel, $tekst ) {
	if ( ! pcb_rem( 'stafpush', 30, HOUR_IN_SECONDS ) ) {
		return;
	}
	$ids = array_merge( get_users( array( 'role' => 'administrator', 'fields' => 'ID' ) ), get_users( array( 'meta_key' => 'pcb_rol', 'meta_value' => 'mod', 'fields' => 'ID' ) ) );
	$ids = array_filter( array_map( 'intval', $ids ), function ( $id ) {
		return get_current_user_id() !== $id && pcb_is_staf( $id );
	} );
	pcb_push_lid( $ids, $titel, $tekst, '/beheer' );
}

/** Elk bericht, of rustig: in groepen hooguit één per 10 minuten. */
pcb_route( 'POST', '/push-stand', 'lid', function ( $r ) {
	update_user_meta( get_current_user_id(), 'pcb_rustig', empty( $r['rustig'] ) ? 0 : 1 );
	return array( 'ok' => 1 );
} );

/** Testmelding naar het apparaat waarop je tikt. */
pcb_route( 'POST', '/push-test', 'lid', function ( $r ) {
	global $wpdb;
	$ik = get_current_user_id();
	if ( ! pcb_rem( 'pushtest' . $ik, 6, 600 ) ) {
		return pcb_fout( 'Even wachten. Probeer het over 10 minuten nog eens.', 429 );
	}
	$s    = $wpdb->get_row( $wpdb->prepare( 'SELECT * FROM ' . pcb_t( 'push' ) . ' WHERE user_id = %d AND hash = %s', $ik, hash( 'sha256', (string) $r['endpoint'] ) ) );
	$code = $s ? pcb_push_eigen( $s, array( 'titel' => 'Het werkt! 🎉', 'tekst' => 'Zo zie je een nieuw bericht van ' . pcb_inst( 'naam' ) . '.', 'chat' => 0, 'test' => 1 ) ) : 0;
	return $code >= 200 && $code < 300 ? array( 'ok' => 1 ) : pcb_fout( 'De testmelding kon niet worden verstuurd. Zet meldingen uit en weer aan, en probeer het nog eens.', 500 );
} );

add_action( 'pcb_push', function ( $bericht, $na ) {
	global $wpdb;
	$b = $wpdb->get_row( $wpdb->prepare( 'SELECT b.*, c.soort, c.lid_a, c.lid_b FROM ' . pcb_t( 'berichten' ) . ' b JOIN ' . pcb_t( 'chats' ) . " c ON c.id = b.chat_id WHERE b.id = %d AND b.status = 'live'", $bericht ) );
	if ( ! $b ) {
		return;
	}
	$p     = pcb_t( 'push' );
	$extra = 'prive' === $b->soort ? $wpdb->prepare( ' AND p.user_id IN (%d, %d)', $b->lid_a, $b->lid_b ) : '';
	$subs  = $wpdb->get_results( $wpdb->prepare( "SELECT p.*, COALESCE(g.gedempt, 0) gedempt, COALESCE(g.laatst, 0) laatst FROM $p p LEFT JOIN " . pcb_t( 'gelezen' ) . " g ON g.user_id = p.user_id AND g.chat_id = %d WHERE p.id > %d AND p.user_id <> %d$extra ORDER BY p.id LIMIT 50", $b->chat_id, $na, $b->user_id ) );
	$op    = $b->antwoord_op ? (int) $wpdb->get_var( $wpdb->prepare( 'SELECT user_id FROM ' . pcb_t( 'berichten' ) . ' WHERE id = %d', $b->antwoord_op ) ) : 0;
	if ( count( $subs ) === 50 ) {
		wp_schedule_single_event( time(), 'pcb_push', array( (int) $bericht, (int) end( $subs )->id ) );
	}
	$noemt = pcb_noemt_lijst( $b->noemt );
	foreach ( $subs as $s ) {
		if ( $s->gedempt || $s->laatst >= $b->id || 'ok' !== pcb_toegang( $s->user_id ) || in_array( (int) $b->user_id, pcb_blokken( $s->user_id ), true ) ) {
			continue;
		}
		// Wie "Rustig" koos, krijgt in groepen hooguit één melding per 10 minuten, tot het lid weer gekeken heeft.
		$direct = 'groep' !== $b->soort || $op === (int) $s->user_id || in_array( (int) $s->user_id, $noemt, true );
		if ( ! $direct && $s->gemeld > pcb_ms() - 600000 && get_user_meta( $s->user_id, 'pcb_rustig', true ) ) {
			continue;
		}
		pcb_push_stuur( $s );
	}
}, 10, 2 );

/** De tekst van de melding, opgehaald door de app op de telefoon. */
function pcb_push_laatste() {
	global $wpdb;
	$ik  = get_current_user_id();
	$uit = array( 'titel' => pcb_inst( 'naam' ), 'tekst' => 'Er is een nieuw bericht.', 'chat' => 0 );
	if ( ! $ik ) {
		return $uit;
	}
	// Ligt er een eigen melding klaar voor dit apparaat, zoals "Nieuw lid wacht"?
	$e = isset( $_GET['e'] ) && is_string( $_GET['e'] ) ? $_GET['e'] : '';
	$s = $wpdb->get_row( $wpdb->prepare( 'SELECT id, wacht FROM ' . pcb_t( 'push' ) . " WHERE user_id = %d AND wacht <> '' AND (hash = %s OR %s = '') LIMIT 1", $ik, $e, $e ) );
	if ( $s ) {
		$wpdb->update( pcb_t( 'push' ), array( 'wacht' => '' ), array( 'id' => $s->id ) );
		$m = json_decode( $s->wacht, true );
		if ( is_array( $m ) && $m['tijd'] > pcb_ms() - DAY_IN_SECONDS * 1000 ) {
			return $m;
		}
	}
	if ( ! pcb_is_lid() ) {
		return $uit;
	}
	$b = $wpdb->get_row( $wpdb->prepare( 'SELECT b.*, c.soort, c.naam FROM ' . pcb_t( 'berichten' ) . ' b JOIN ' . pcb_t( 'chats' ) . ' c ON c.id = b.chat_id LEFT JOIN ' . pcb_t( 'gelezen' ) . " g ON g.chat_id = b.chat_id AND g.user_id = %d WHERE b.status = 'live' AND b.stil = 0 AND b.user_id <> %d AND b.id > GREATEST(COALESCE(g.laatst, 0), COALESCE(g.wis, 0)) AND COALESCE(g.gedempt, 0) = 0 AND (c.soort <> 'prive' OR c.lid_a = %d OR c.lid_b = %d) ORDER BY b.id DESC LIMIT 1", $ik, $ik, $ik, $ik ) );
	if ( $b ) {
		// De laatste ongelezen berichten uit deze chat onder elkaar, het nieuwste onderaan.
		$waar   = $wpdb->prepare( ' FROM ' . pcb_t( 'berichten' ) . " WHERE chat_id = %d AND status = 'live' AND stil = 0 AND user_id <> %d AND id > (SELECT COALESCE(MAX(GREATEST(laatst, wis)), 0) FROM " . pcb_t( 'gelezen' ) . ' WHERE chat_id = %d AND user_id = %d)', $b->chat_id, $ik, $b->chat_id, $ik );
		$aantal = (int) $wpdb->get_var( 'SELECT COUNT(*)' . $waar );
		$regels = array();
		foreach ( array_reverse( $wpdb->get_results( 'SELECT *' . $waar . ' ORDER BY id DESC LIMIT 4' ) ) as $x ) {
			$regels[] = ( 'groep' === $b->soort ? pcb_naam( $x->user_id ) . ': ' : '' ) . pcb_kort( $x, $aantal > 1 ? 80 : 140 );
		}
		$uit['titel'] = ( 'prive' === $b->soort ? pcb_naam( $b->user_id ) : $b->naam ) . ( $aantal > 1 ? ' (' . $aantal . ' nieuw)' : '' );
		if ( 'prive' !== $b->soort && in_array( $ik, pcb_noemt_lijst( $b->noemt ), true ) ) {
			$uit['titel'] = pcb_naam( $b->user_id ) . ' noemde je in ' . $b->naam;
		}
		$uit['tekst'] = implode( "\n", $regels );
		$uit['kort']  = end( $regels );
		$uit['chat']  = (int) $b->chat_id;
		$uit['tijd']  = (int) $b->tijd;
	}
	return $uit;
}
