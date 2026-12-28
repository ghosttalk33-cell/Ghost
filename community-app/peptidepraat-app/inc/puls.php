<?php
/**
 * Lichte controle op nieuws. Per chat staat er een piepklein bestandje met alleen een tijdstip.
 * De app kijkt daarnaar en vraagt WordPress pas iets als dat verandert. Zo blijft de website snel.
 */

defined( 'ABSPATH' ) || exit;

function pcb_puls_pad( $wat ) {
	return 'community/puls/' . substr( wp_hash( 'pcb_puls_' . $wat ), 0, 24 ) . '.txt';
}

/** Adres van het bestandje, of leeg als deze server het niet kan maken. Dan vraagt de app het op de gewone manier. */
function pcb_puls_url( $wat ) {
	$map = wp_get_upload_dir();
	$pad = pcb_puls_pad( $wat );
	if ( ! is_file( $map['basedir'] . '/' . $pad ) && ! pcb_puls_schrijf( $wat ) ) {
		return '';
	}
	return $map['baseurl'] . '/' . $pad;
}

function pcb_puls_schrijf( $wat ) {
	$doel = wp_get_upload_dir()['basedir'] . '/' . pcb_puls_pad( $wat );
	if ( ! is_dir( dirname( $doel ) ) && ! wp_mkdir_p( dirname( $doel ) ) && ! pcb_is_map( dirname( $doel ) ) ) {
		return false;
	}
	if ( ! is_file( dirname( $doel ) . '/index.html' ) ) {
		@file_put_contents( dirname( $doel ) . '/index.html', '' ); // Geen lijst met bestanden tonen.
	}
	return (bool) @file_put_contents( $doel, pcb_ms() . '.' . wp_rand( 100, 999 ), LOCK_EX );
}

/** Er is iets veranderd in deze chat. Met $lijst ook in de chatlijst. */
function pcb_puls( $chat, $lijst = true ) {
	if ( $chat ) {
		pcb_puls_schrijf( 'chat' . (int) $chat );
	}
	if ( $lijst ) {
		pcb_puls_schrijf( 'lijst' );
	}
}

/** Iets dat alle open schermen raakt, zoals een lid dat geen toegang meer heeft. */
function pcb_puls_alles() {
	global $wpdb;
	foreach ( $wpdb->get_col( 'SELECT id FROM ' . pcb_t( 'chats' ) . " WHERE soort <> 'prive'" ) as $id ) {
		pcb_puls( $id, false );
	}
	pcb_puls( 0 );
}

function pcb_puls_weg( $chat ) {
	wp_delete_file( wp_get_upload_dir()['basedir'] . '/' . pcb_puls_pad( 'chat' . (int) $chat ) );
}

/** Twee verzoeken tegelijk kunnen dezelfde map aanmaken; dan is hij er gewoon al. */
function pcb_is_map( $pad ) {
	clearstatcache();
	return is_dir( $pad ) || wp_mkdir_p( $pad );
}
