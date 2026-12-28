<?php
/** Leden: rollen, inloggen, aanmelden, profiel en account verwijderen. */

defined( 'ABSPATH' ) || exit;

function pcb_is_baas( $id = 0 ) {
	$id = $id ? $id : get_current_user_id();
	return $id && user_can( $id, 'manage_options' );
}

function pcb_is_staf( $id = 0 ) {
	$id = $id ? (int) $id : get_current_user_id();
	return $id && ( pcb_is_baas( $id ) || ( 'mod' === get_user_meta( $id, 'pcb_rol', true ) && 'ok' === pcb_toegang( $id ) ) );
}

/** ok | ban | wacht */
function pcb_toegang( $id ) {
	if ( pcb_is_baas( $id ) ) {
		return 'ok';
	}
	if ( get_user_meta( $id, 'pcb_ban', true ) ) {
		return 'ban';
	}
	return get_user_meta( $id, 'pcb_wacht', true ) ? 'wacht' : 'ok';
}

function pcb_is_lid() {
	$id = get_current_user_id();
	return $id && 'ok' === pcb_toegang( $id ) && get_user_meta( $id, 'pcb_lid', true );
}

/**
 * Weergavenaam. Een WordPress-gebruikersnaam waarmee je inlogt, tonen we nooit.
 */
function pcb_naam( $id ) {
	$u = get_userdata( $id );
	if ( ! $u ) {
		return 'Oud-lid';
	}
	$naam = get_user_meta( $id, 'pcb_naam', true );
	if ( $naam ) {
		return $naam;
	}
	if ( pcb_is_baas( $id ) ) {
		return 'Beheerder';
	}
	if ( $u->display_name && $u->display_name !== $u->user_login && ! is_email( $u->display_name ) ) {
		return $u->display_name;
	}
	return 'Lid ' . $id;
}

function pcb_naam_controle( $naam, $id = 0 ) {
	global $wpdb;
	if ( mb_strlen( $naam ) < 2 || mb_strlen( $naam ) > 30 || ! preg_match( "/^[\p{L}\p{N} ._'-]+$/u", $naam ) ) {
		return pcb_fout( 'Kies een naam van 2 tot 30 letters of cijfers.' );
	}
	$bezet = $wpdb->get_var( $wpdb->prepare( "SELECT user_id FROM {$wpdb->usermeta} WHERE meta_key = 'pcb_naam' AND meta_value = %s AND user_id <> %d LIMIT 1", $naam, $id ) );
	if ( $bezet || ( ! pcb_is_baas( $id ) && preg_match( '/^(beheerder|admin|baas|moderator|oud-lid|' . preg_quote( pcb_inst( 'naam' ), '/' ) . ')$/iu', $naam ) ) ) {
		return pcb_fout( 'Deze naam is al bezet. Kies een andere.' );
	}
	return true;
}

/** Wat anderen van een lid zien. */
function pcb_lid( $id ) {
	static $cache = array();
	$id = (int) $id;
	if ( ! isset( $cache[ $id ] ) ) {
		$media        = (int) get_user_meta( $id, 'pcb_avatar', true );
		$cache[ $id ] = array(
			'id'     => $id,
			'naam'   => pcb_naam( $id ),
			'avatar' => $media ? pcb_media_url( $media ) : '',
			'rol'    => pcb_is_baas( $id ) ? 'baas' : ( pcb_is_staf( $id ) ? 'mod' : '' ),
		);
	}
	return $cache[ $id ];
}

function pcb_is_gedempt( $id ) {
	$tot = (int) get_user_meta( $id, 'pcb_stil', true );
	return $tot > time() ? $tot : 0;
}

/** Alles wat de app bij het openen nodig heeft. */
function pcb_sessie() {
	$id   = get_current_user_id();
	$inst = pcb_inst();
	$uit  = array(
		'naam'        => $inst['naam'],
		'welkom'      => $inst['welkom'],
		'afzender'    => $inst['afzender'],
		'regels'      => $inst['regels'],
		'registratie' => $inst['registratie'],
		'dm'          => (int) $inst['dm'],
		'provincies'  => PCB_PROVINCIES,
		'push'        => pcb_push_publiek(),
		'nonce'       => $id ? wp_create_nonce( 'wp_rest' ) : '',
		'ik'          => null,
		'upload'      => wp_max_upload_size(),
	);
	if ( $id ) {
		if ( ! get_user_meta( $id, 'pcb_lid', true ) ) {
			// Bestaande websiteaccounts volgen dezelfde toelatingsregel als nieuwe leden.
			if ( 'open' !== $inst['registratie'] && ! pcb_is_baas( $id ) ) {
				update_user_meta( $id, 'pcb_wacht', 1 );
				$nieuw = true;
			}
			update_user_meta( $id, 'pcb_lid', time() );
			pcb_begin_gelezen( $id );
			if ( ! empty( $nieuw ) ) {
				pcb_meld_wachtend( $id );
			}
		}
		// Hooguit één keer per uur bijhouden dat iemand de app gebruikt, alleen voor de aantallen in het overzicht.
		if ( (int) get_user_meta( $id, 'pcb_gezien', true ) < time() - HOUR_IN_SECONDS ) {
			update_user_meta( $id, 'pcb_gezien', time() );
		}
		$uit['ik'] = array_merge( pcb_lid( $id ), array(
			'toegang' => pcb_toegang( $id ),
			'staf'    => pcb_is_staf( $id ),
			'baas'    => pcb_is_baas( $id ),
			'bio'     => (string) get_user_meta( $id, 'pcb_bio', true ),
			'email'   => wp_get_current_user()->user_email,
			'stil'    => pcb_is_gedempt( $id ),
			'rustig'  => (int) get_user_meta( $id, 'pcb_rustig', true ),
			'provincie' => (string) get_user_meta( $id, 'pcb_provincie', true ),
			'uitleg'  => ! get_user_meta( $id, 'pcb_uitleg', true ) && (int) get_user_meta( $id, 'pcb_lid', true ) > time() - 14 * DAY_IN_SECONDS,
		) );
		if ( 'ok' !== $uit['ik']['toegang'] ) {
			unset( $uit['ik']['email'] );
		}
	}
	return $uit;
}

/** Een nieuw lid begint zonder honderden ongelezen berichten. */
function pcb_begin_gelezen( $id ) {
	global $wpdb;
	$wpdb->query( $wpdb->prepare( 'INSERT IGNORE INTO ' . pcb_t( 'gelezen' ) . ' (chat_id, user_id, laatst) SELECT id, %d, laatste_id FROM ' . pcb_t( 'chats' ) . " WHERE soort <> 'prive'", $id ) );
}

/** Popup voor de beheerders, plus een mail voor wie geen meldingen heeft. */
function pcb_meld_wachtend( $id ) {
	pcb_mail_baas( 'wacht', 'Er wacht een nieuw lid op goedkeuring.' );
	pcb_push_staf( 'Nieuw lid wacht', pcb_naam( $id ) . ' wil meedoen. Tik om toe te laten.' );
	pcb_puls( 0 );
}

/** Mail naar de baas, hooguit één keer per uur per onderwerp. */
function pcb_mail_baas( $soort, $tekst ) {
	if ( pcb_rem( 'mail' . $soort, 1, HOUR_IN_SECONDS ) ) {
		wp_mail( get_option( 'admin_email' ), pcb_inst( 'naam' ) . ': ' . $tekst, $tekst . "\n\nOpen Beheer in de app:\n" . pcb_app_url() . '#/beheer' );
	}
}

/* ---------- Inloggen en aanmelden ---------- */

pcb_route( 'POST', '/login', 'gast', function ( $r ) {
	$mail = trim( (string) $r['email'] );
	$ww   = (string) $r['wachtwoord'];
	if ( ! pcb_rem( 'login' . pcb_ip(), 60, 600 ) || ! pcb_rem( 'login' . strtolower( $mail ), 10, 600 ) ) {
		return pcb_fout( 'Te vaak geprobeerd. Wacht 10 minuten.', 429 );
	}
	$poging = array( 'user_login' => $mail, 'user_password' => $ww, 'remember' => true );
	$u      = wp_signon( $poging );
	if ( is_wp_error( $u ) && 'incorrect_password' === $u->get_error_code() && wp_slash( $ww ) !== $ww ) {
		$poging['user_password'] = wp_slash( $ww ); // WordPress bewaart ' en \ soms met een extra teken.
		$u = wp_signon( $poging );
	}
	if ( is_wp_error( $u ) ) {
		$gewoon = array( 'invalid_username', 'invalid_email', 'incorrect_password', 'empty_username', 'empty_password', 'invalidcombo' );
		$tekst  = in_array( $u->get_error_code(), $gewoon, true ) ? 'E-mailadres of wachtwoord klopt niet.' : wp_strip_all_tags( $u->get_error_message() );
		return pcb_fout( $tekst ? $tekst : 'Inloggen lukt niet.', 403 );
	}
	return array( 'ok' => 1 );
} );

pcb_route( 'POST', '/uitloggen', 'gast', function () {
	wp_logout();
	return array( 'ok' => 1 );
} );

pcb_route( 'POST', '/vergeten', 'gast', function ( $r ) {
	if ( ! pcb_rem( 'vergeten' . pcb_ip(), 15, HOUR_IN_SECONDS ) ) {
		return pcb_fout( 'Te vaak geprobeerd. Wacht een uur.', 429 );
	}
	$mail = strtolower( sanitize_email( (string) $r['email'] ) );
	$u    = $mail ? get_user_by( 'email', $mail ) : false;
	// Altijd hetzelfde antwoord, zodat niemand kan zien of een adres bekend is.
	if ( $u && pcb_rem( 'vergeten' . $mail, 4, HOUR_IN_SECONDS ) ) {
		$app = pcb_inst( 'naam' );
		if ( pcb_herstel_met_code( $u ) ) {
			$code = (string) wp_rand( 100000, 999999 );
			set_transient( 'pcb_herstel_' . md5( $mail ), array( wp_hash( 'herstel' . $mail . $code ), 0 ), 20 * MINUTE_IN_SECONDS );
			wp_mail( $u->user_email, $code . ' is je code voor ' . $app, "Hoi,\n\nJe wilt een nieuw wachtwoord voor $app. Je code is: $code\n\nVul hem in de app in en kies een nieuw wachtwoord. De code werkt 20 minuten.\nGeef deze code aan niemand. Heb je dit niet gevraagd? Dan hoef je niets te doen." );
			return array( 'ok' => 1 );
		}
		$sleutel = pcb_herstelsleutel( $u );
		if ( ! is_wp_error( $sleutel ) ) {
			$link = network_site_url( 'wp-login.php?action=rp&key=' . rawurlencode( $sleutel ) . '&login=' . rawurlencode( $u->user_login ), 'login' );
			wp_mail( $u->user_email, 'Nieuw wachtwoord voor ' . $app, "Hoi,\n\nJe wilt een nieuw wachtwoord voor $app. Je bent beheerder, daarom krijg je een veilige link in plaats van een code:\n\n$link\n\nOpen daarna de app en log in met je nieuwe wachtwoord:\n" . pcb_app_url() . "\n\nDe link werkt 24 uur. Heb je dit niet gevraagd? Dan hoef je niets te doen." );
		}
	}
	return array( 'ok' => 1 );
} );

/**
 * Sleutel voor een nieuw wachtwoord. Niet via retrieve_password(): beveiligingsplugins
 * haken daarop in en sturen dan door naar de inlogpagina, waar de app niets mee kan.
 */
function pcb_herstelsleutel( $u ) {
	$stop = function () {
		throw new RuntimeException( 'doorsturen tegengehouden' );
	};
	add_filter( 'wp_redirect', $stop, PHP_INT_MIN );
	try {
		$sleutel = get_password_reset_key( $u );
	} catch ( RuntimeException $e ) {
		foreach ( array( 'retreive_password', 'retrieve_password', 'retrieve_password_key' ) as $haak ) {
			remove_all_actions( $haak ); // Alleen voor dit ene verzoek.
		}
		try {
			$sleutel = get_password_reset_key( $u );
		} catch ( RuntimeException $e ) {
			$sleutel = new WP_Error( 'pcb', $e->getMessage() );
		}
	}
	remove_filter( 'wp_redirect', $stop, PHP_INT_MIN );
	return $sleutel;
}

function pcb_uitgenodigd( $code ) {
	$goed = pcb_inst( 'uitnodiging' );
	return $goed && is_string( $code ) && hash_equals( $goed, $code );
}

function pcb_mag_aanmelden( $r ) {
	if ( 'link' === pcb_inst( 'registratie' ) && ! pcb_uitgenodigd( $r['uitnodiging'] ) ) {
		return pcb_fout( 'Aanmelden kan alleen met een uitnodigingslink.', 403 );
	}
	return true;
}

/** Stap 1: code naar het e-mailadres. */
pcb_route( 'POST', '/code', 'gast', function ( $r ) {
	$mag = pcb_mag_aanmelden( $r );
	if ( is_wp_error( $mag ) ) {
		return $mag;
	}
	$mail = strtolower( sanitize_email( (string) $r['email'] ) );
	if ( ! is_email( $mail ) ) {
		return pcb_fout( 'Vul een geldig e-mailadres in.' );
	}
	$naam = pcb_naam_controle( pcb_regel( $r['naam'], 60 ) );
	if ( is_wp_error( $naam ) ) {
		return $naam;
	}
	if ( ! pcb_rem( 'code' . pcb_ip(), 30, HOUR_IN_SECONDS ) || ! pcb_rem( 'code' . $mail, 4, HOUR_IN_SECONDS ) ) {
		return pcb_fout( 'Te veel codes aangevraagd. Wacht een uur.', 429 );
	}
	$app = pcb_inst( 'naam' );
	if ( email_exists( $mail ) ) {
		// Niet verklappen dat dit adres al lid is; de eigenaar krijgt het per mail te horen.
		$ok = wp_mail( $mail, $app . ': je hebt al een account', "Hoi,\n\nIemand probeerde zich met dit e-mailadres aan te melden, maar je hebt al een account. Log in met je bestaande wachtwoord, of kies in de app \"Wachtwoord vergeten\".\n\n" . pcb_app_url() );
	} else {
		$code = (string) wp_rand( 100000, 999999 );
		set_transient( 'pcb_code_' . md5( $mail ), array( wp_hash( $mail . $code ), 0 ), 20 * MINUTE_IN_SECONDS );
		$ok = wp_mail( $mail, $code . ' is je code voor ' . $app, "Welkom!\n\nJe code is: $code\n\nVul hem in de app in. De code werkt 20 minuten.\nHeb je je niet aangemeld? Dan hoef je niets te doen." );
	}
	return $ok ? array( 'ok' => 1 ) : pcb_fout( 'De mail kon niet worden verstuurd. Probeer het later opnieuw.', 500 );
} );

/** Stap 2: account aanmaken met de code. */
pcb_route( 'POST', '/registreer', 'gast', function ( $r ) {
	$mag = pcb_mag_aanmelden( $r );
	if ( is_wp_error( $mag ) ) {
		return $mag;
	}
	$mail = strtolower( sanitize_email( (string) $r['email'] ) );
	$naam = pcb_regel( $r['naam'], 60 );
	$ww   = (string) $r['wachtwoord'];
	if ( empty( $r['akkoord'] ) ) {
		return pcb_fout( 'Je moet 18 jaar of ouder zijn en akkoord gaan met de huisregels.' );
	}
	if ( strlen( $ww ) < 10 ) {
		return pcb_fout( 'Kies een wachtwoord van minstens 10 tekens.' );
	}
	$ok = pcb_naam_controle( $naam );
	if ( is_wp_error( $ok ) ) {
		return $ok;
	}
	$sleutel = 'pcb_code_' . md5( $mail );
	$stand   = get_transient( $sleutel );
	if ( ! is_array( $stand ) || $stand[1] >= 5 ) {
		return pcb_fout( 'De code is verlopen. Vraag een nieuwe aan.' );
	}
	if ( ! hash_equals( $stand[0], wp_hash( $mail . preg_replace( '/\D/', '', (string) $r['code'] ) ) ) ) {
		$stand[1]++;
		set_transient( $sleutel, $stand, 20 * MINUTE_IN_SECONDS );
		return pcb_fout( 'Deze code klopt niet.' );
	}
	delete_transient( $sleutel );

	$id = wp_insert_user( array(
		'user_login'           => 'lid_' . strtolower( wp_generate_password( 10, false ) ),
		'user_email'           => $mail,
		'user_pass'            => $ww,
		'display_name'         => $naam,
		'nickname'             => $naam,
		'role'                 => 'subscriber',
		'show_admin_bar_front' => 'false',
	) );
	if ( is_wp_error( $id ) ) {
		return pcb_fout( 'Aanmelden lukt niet. Probeer het later opnieuw.' );
	}
	update_user_meta( $id, 'pcb_naam', $naam );
	update_user_meta( $id, 'pcb_lid', time() );
	update_user_meta( $id, 'pcb_via_app', 1 );
	if ( 'keuren' === pcb_inst( 'registratie' ) && ! pcb_uitgenodigd( $r['uitnodiging'] ) ) {
		update_user_meta( $id, 'pcb_wacht', 1 );
		pcb_meld_wachtend( $id );
	}
	pcb_begin_gelezen( $id );
	wp_set_auth_cookie( $id, true );
	return array( 'ok' => 1 );
} );

/* ---------- Profiel ---------- */

/** Naam, tekst en foto opslaan. De foto is altijd geüpload door wie nu is ingelogd. */
function pcb_profiel_bewaar( $id, $r ) {
	global $wpdb;
	if ( isset( $r['naam'] ) ) {
		$naam = pcb_regel( $r['naam'], 60 );
		$ok   = pcb_naam_controle( $naam, $id );
		if ( is_wp_error( $ok ) ) {
			return $ok;
		}
		update_user_meta( $id, 'pcb_naam', $naam );
	}
	if ( isset( $r['bio'] ) ) {
		update_user_meta( $id, 'pcb_bio', wp_slash( pcb_tekst( $r['bio'], 200 ) ) );
	}
	if ( isset( $r['avatar'] ) ) {
		$oud   = (int) get_user_meta( $id, 'pcb_avatar', true );
		$nieuw = $wpdb->get_row( $wpdb->prepare( 'SELECT * FROM ' . pcb_t( 'media' ) . " WHERE id = %d AND user_id = %d AND soort = 'foto' AND bericht_id = 0", $r['avatar'], get_current_user_id() ) );
		if ( $r['avatar'] && ! $nieuw ) {
			return pcb_fout( 'Deze foto werkt niet.' );
		}
		if ( $nieuw ) {
			$wpdb->update( pcb_t( 'media' ), array( 'user_id' => $id ), array( 'id' => $nieuw->id ) );
			update_user_meta( $id, 'pcb_avatar', (int) $nieuw->id );
		} else {
			delete_user_meta( $id, 'pcb_avatar' );
		}
		if ( $oud && ( ! $nieuw || $oud !== (int) $nieuw->id ) ) {
			pcb_media_weg( $wpdb->get_row( $wpdb->prepare( 'SELECT * FROM ' . pcb_t( 'media' ) . ' WHERE id = %d', $oud ) ) );
		}
	}
	return array( 'ok' => 1 );
}

pcb_route( 'POST', '/profiel', 'lid', function ( $r ) {
	return pcb_profiel_bewaar( get_current_user_id(), $r );
} );

/** De baas kan het profiel van elk lid aanpassen. */
pcb_route( 'POST', '/lid/(?P<id>\d+)/profiel', 'baas', function ( $r ) {
	$id = (int) $r['id'];
	if ( ! get_user_meta( $id, 'pcb_lid', true ) ) {
		return pcb_fout( 'Dit lid bestaat niet meer.', 404 );
	}
	$ok = pcb_profiel_bewaar( $id, $r );
	if ( ! is_wp_error( $ok ) ) {
		pcb_log( 'profiel', $id );
		pcb_puls_alles();
	}
	return $ok;
} );

pcb_route( 'POST', '/account-weg', 'gast', function ( $r ) {
	$u = wp_get_current_user();
	if ( ! $u->ID ) {
		return pcb_fout( 'Log eerst in.', 401 );
	}
	if ( pcb_is_baas( $u->ID ) ) {
		return pcb_fout( 'De baas kan zijn account hier niet verwijderen.' );
	}
	if ( ! pcb_rem( 'weg' . $u->ID, 5, 600 ) || ! wp_check_password( (string) $r['wachtwoord'], $u->user_pass, $u->ID ) ) {
		return pcb_fout( 'Je wachtwoord klopt niet.', 403 );
	}
	// Een verbannen lid mag zijn gegevens wissen, maar de ban moet blijven staan.
	$alleen_app = get_user_meta( $u->ID, 'pcb_via_app', true ) && array( 'subscriber' ) === array_values( $u->roles ) && ! count_user_posts( $u->ID ) && 'ban' !== pcb_toegang( $u->ID );
	pcb_wis_lid( $u->ID );
	wp_logout();
	if ( $alleen_app ) {
		require_once ABSPATH . 'wp-admin/includes/user.php';
		wp_delete_user( $u->ID );
	}
	return array( 'ok' => 1 );
} );

/** Alles van een lid uit de app wissen. */
function pcb_wis_lid( $id ) {
	global $wpdb;
	$id = (int) $id;
	pcb_wis_berichten( $id );
	foreach ( $wpdb->get_results( $wpdb->prepare( 'SELECT * FROM ' . pcb_t( 'media' ) . ' WHERE user_id = %d', $id ) ) as $m ) {
		pcb_media_weg( $m );
	}
	foreach ( array( 'gelezen', 'emoji', 'stemmen', 'rapporten', 'push' ) as $t ) {
		$wpdb->delete( pcb_t( $t ), array( 'user_id' => $id ) );
	}
	$wpdb->update( pcb_t( 'log' ), array( 'betreft' => 0 ), array( 'betreft' => $id ) );
	foreach ( array( 'naam', 'bio', 'avatar', 'lid', 'rol', 'stil', 'blok', 'provincie', 'uitleg', 'gezien', 'rustig' ) as $m ) {
		delete_user_meta( $id, 'pcb_' . $m );
	}
}
add_action( 'delete_user', 'pcb_wis_lid' );

/** Alle berichten van een lid leegmaken (er blijft "verwijderd" staan). */
function pcb_wis_berichten( $id, $prive_ook = true ) {
	global $wpdb;
	$extra = $prive_ook ? '' : ' AND chat_id IN (SELECT id FROM ' . pcb_t( 'chats' ) . " WHERE soort <> 'prive')";
	foreach ( $wpdb->get_results( $wpdb->prepare( 'SELECT * FROM ' . pcb_t( 'berichten' ) . " WHERE user_id = %d AND status <> 'weg'" . $extra, $id ) ) as $b ) {
		pcb_bericht_weg( $b );
	}
}

/* ---------- Ledenlijst ---------- */

pcb_route( 'GET', '/leden', 'lid', function ( $r ) {
	$staf = pcb_is_staf();
	$zoek = mb_strtolower( pcb_regel( $r['zoek'], 40 ) );
	$uit  = array();
	foreach ( get_users( array( 'meta_key' => 'pcb_lid', 'fields' => 'ID', 'number' => 3000 ) ) as $id ) {
		$toegang = pcb_toegang( $id );
		if ( 'ok' !== $toegang && ! $staf ) {
			continue;
		}
		$lid = pcb_lid( $id );
		if ( '' !== $zoek && false === mb_strpos( mb_strtolower( $lid['naam'] ), $zoek ) ) {
			continue;
		}
		if ( $staf ) {
			$lid['toegang'] = $toegang;
			$lid['stil']    = pcb_is_gedempt( $id );
		}
		$uit[] = $lid;
	}
	usort( $uit, function ( $a, $b ) {
		$v = array( 'baas' => 0, 'mod' => 1, '' => 2 );
		return $v[ $a['rol'] ] === $v[ $b['rol'] ] ? strcasecmp( $a['naam'], $b['naam'] ) : $v[ $a['rol'] ] - $v[ $b['rol'] ];
	} );
	return array( 'aantal' => count( $uit ), 'leden' => array_slice( $uit, 0, 300 ) );
} );

pcb_route( 'GET', '/lid/(?P<id>\d+)', 'lid', function ( $r ) {
	$id = (int) $r['id'];
	if ( ! get_user_meta( $id, 'pcb_lid', true ) || ( 'ok' !== pcb_toegang( $id ) && ! pcb_is_staf() ) ) {
		return pcb_fout( 'Dit lid bestaat niet meer.', 404 );
	}
	$uit          = pcb_lid( $id );
	$uit['bio']   = (string) get_user_meta( $id, 'pcb_bio', true );
	$uit['sinds'] = (int) get_user_meta( $id, 'pcb_lid', true ) * 1000;
	$uit['blok']  = in_array( $id, pcb_blokken( get_current_user_id() ), true );
	if ( pcb_is_staf() ) {
		$uit['toegang'] = pcb_toegang( $id );
		$uit['stil']    = pcb_is_gedempt( $id );
	}
	return $uit;
} );

function pcb_blokken( $id ) {
	return array_map( 'intval', array_filter( (array) get_user_meta( $id, 'pcb_blok', true ) ) );
}

pcb_route( 'POST', '/lid/(?P<id>\d+)/blok', 'lid', function ( $r ) {
	$ik   = get_current_user_id();
	$lijst = array_diff( pcb_blokken( $ik ), array( (int) $r['id'] ) );
	if ( ! empty( $r['aan'] ) ) {
		$lijst[] = (int) $r['id'];
	}
	update_user_meta( $ik, 'pcb_blok', array_values( $lijst ) );
	return array( 'ok' => 1 );
} );

/* ---------- AVG: meelopen met Gereedschap > Persoonsgegevens in WordPress ---------- */

add_filter( 'wp_privacy_personal_data_erasers', function ( $e ) {
	$e['pcb'] = array(
		'eraser_friendly_name' => 'Community-app',
		'callback'             => function ( $mail ) {
			$u = get_user_by( 'email', $mail );
			if ( $u ) {
				pcb_wis_lid( $u->ID );
			}
			return array( 'items_removed' => (bool) $u, 'items_retained' => false, 'messages' => array(), 'done' => true );
		},
	);
	return $e;
} );

add_filter( 'wp_privacy_personal_data_exporters', function ( $e ) {
	$e['pcb'] = array(
		'exporter_friendly_name' => 'Community-app',
		'callback'               => function ( $mail, $pagina = 1 ) {
			global $wpdb;
			$u = get_user_by( 'email', $mail );
			if ( ! $u ) {
				return array( 'data' => array(), 'done' => true );
			}
			$rijen = $wpdb->get_results( $wpdb->prepare( 'SELECT id, tekst, tijd FROM ' . pcb_t( 'berichten' ) . " WHERE user_id = %d AND status <> 'weg' ORDER BY id LIMIT 500 OFFSET %d", $u->ID, 500 * ( max( 1, (int) $pagina ) - 1 ) ) );
			$data  = array();
			foreach ( $rijen as $b ) {
				$data[] = array(
					'group_id'    => 'pcb',
					'group_label' => 'Berichten in de community-app',
					'item_id'     => 'pcb-' . $b->id,
					'data'        => array(
						array( 'name' => 'Datum', 'value' => gmdate( 'Y-m-d H:i', (int) ( $b->tijd / 1000 ) ) . ' UTC' ),
						array( 'name' => 'Bericht', 'value' => esc_html( $b->tekst ) ),
					),
				);
			}
			return array( 'data' => $data, 'done' => count( $rijen ) < 500 );
		},
	);
	return $e;
} );
