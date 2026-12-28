<?php
/**
 * Links naar de app op de website zelf: menu, communitypagina en privacypagina.
 * Het thema heeft die vast in de code staan. We vullen de kant-en-klare pagina aan,
 * zodat het thema niet aangepast hoeft te worden. Herkent dit de plek niet, dan verandert er niets.
 */

defined( 'ABSPATH' ) || exit;

add_action( 'template_redirect', function () {
	if ( pcb_inst( 'website' ) && ! is_feed() && ! is_robots() && ! is_trackback() ) {
		ob_start( 'pcb_website_aanvullen' );
	}
}, 1 );

function pcb_website_aanvullen( $html ) {
	if ( false === stripos( $html, '</html>' ) ) {
		return $html;
	}
	$app  = esc_url( pcb_app_url() );
	$pad  = trim( (string) wp_parse_url( isset( $_SERVER['REQUEST_URI'] ) ? $_SERVER['REQUEST_URI'] : '', PHP_URL_PATH ), '/' );
	$thuis = trim( (string) wp_parse_url( home_url( '/' ), PHP_URL_PATH ), '/' );
	if ( '' !== $thuis && 0 === strpos( $pad, $thuis . '/' ) ) {
		$pad = substr( $pad, strlen( $thuis ) + 1 );
	}

	// Hoofdmenu, tenzij het thema er zelf al een link naar de app in heeft.
	if ( preg_match( '~<ul class="nav-list".*?</ul>(?=\s*<div class="nav-mobile-extra">)~s', $html, $m, PREG_OFFSET_CAPTURE ) && false === strpos( $m[0][0], $app ) ) {
		$html = substr_replace( $html, '<li><a href="' . $app . '">App</a></li>', $m[0][1] + strlen( $m[0][0] ) - 5, 0 );
		$html = str_replace( '<div class="nav-mobile-extra">', '<div class="nav-mobile-extra"><a class="btn btn-block" href="' . $app . '#/installeren">Download de app</a>', $html );
		// Net te krap met een extra menu-item: laat daar alleen het vergrootglas zien.
		$html = pcb_voeg_voor( $html, '</head>', '<style>@media (min-width:1100px) and (max-width:1160px){.header-search span{display:none}}</style>' );
	}

	if ( 'community' === $pad ) {
		$blok = '<section class="card card-entry" style="margin-bottom:1.5rem"><h2>Praat mee in de app</h2>'
			. '<p>Chat met andere leden over onderzoek, labrapporten en bronnen. Download de app en maak daar je gratis account.</p>'
			. '<p class="card-actions" style="display:flex;flex-wrap:wrap;gap:.625rem"><a class="btn" href="' . $app . '#/installeren">Download de app</a> <a class="btn btn-line" href="' . $app . '">Open in je browser</a></p></section>';
		$html = pcb_voeg_voor( $html, '<aside class="follow follow-band"', $blok );
	} elseif ( in_array( $pad, array( 'privacy', 'privacybeleid' ), true ) && false === strpos( $html, 'Community-app' ) ) {
		$tekst = 'we bewaren je e-mailadres (om in te loggen en je berichten over je account te sturen), je gekozen naam, profielfoto en de berichten, foto’s, spraakberichten en stemmen die je plaatst. Alles staat op onze eigen hosting. Zet je meldingen aan, dan stuurt je browser een signaal via de dienst van Google, Apple, Mozilla of Microsoft; de inhoud van berichten gaat daar niet langs. Kies je een provincie, dan gebruiken we die alleen om jouw groep bovenaan te zetten. We onthouden wanneer je de app voor het laatst gebruikte, alleen om te tellen hoeveel leden actief zijn. Acties van beheerders bewaren we 90 dagen in een logboek. In de app kun je onder “Ik” je account en al je berichten zelf verwijderen.';
		if ( 'privacy' === $pad ) {
			$html = pcb_voeg_voor( $html, '<h2>Delen</h2>', '<h2>Community-app</h2><p>' . ucfirst( $tekst ) . '</p>' );
		} else {
			// Als extra punt onder "Forumaccount" in de lijst met gegevens.
			$html = preg_replace( '~(<li>\s*<strong>Forumaccount.*?</li>)~s', '$1<li><strong>Community-app:</strong> ' . $tekst . '</li>', $html, 1 );
		}
	}
	return $html;
}

function pcb_voeg_voor( $html, $plek, $nieuw ) {
	$i = strpos( $html, $plek );
	return false === $i ? $html : substr_replace( $html, $nieuw, $i, 0 );
}

/** Bewaarde pagina's van Cache Enabler verversen, anders zie je de wijziging niet. */
function pcb_cache_leeg() {
	do_action( 'cache_enabler_clear_complete_cache' );
}
