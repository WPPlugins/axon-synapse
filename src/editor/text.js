/**
 * Fits what the AI returns into the text of a block.
 */
import { create } from '@wordpress/rich-text';

const BLOCKS = 'p, div, h1, h2, h3, h4, h5, h6, ul, ol, li, blockquote';

/**
 * Body of a document with some HTML, detached from the page.
 *
 * @param {string} html HTML of a text.
 */
export const parse = ( html ) =>
	new window.DOMParser().parseFromString( html, 'text/html' ).body;

/**
 * Readable text of some HTML, with its line breaks.
 *
 * @param {string} html HTML of a text.
 */
export const plain = ( html ) =>
	create( {
		html: html.replace( /<\/(p|h[1-6]|li|blockquote)>/g, '$&<br>' ),
	} ).text.trim();

/**
 * Links keep everything they had (`rel` of an affiliate link, classes, data): Synapse
 * only returns the address.
 *
 * @param {string}  original HTML sent to the AI.
 * @param {Element} body     What the AI returned.
 */
function restoreLinks( original, body ) {
	const links = [ ...parse( original ).querySelectorAll( 'a[href]' ) ];
	body.querySelectorAll( 'a[href]' ).forEach( ( link ) => {
		const index = links.findIndex(
			( l ) => l.getAttribute( 'href' ) === link.getAttribute( 'href' )
		);
		if ( index >= 0 ) {
			// Two links to the same address: each one takes its own.
			const [ own ] = links.splice( index, 1 );
			own.replaceChildren( ...link.childNodes );
			link.replaceWith( own );
		}
	} );
}

/**
 * The text of a block, which has no paragraphs inside.
 *
 * @param {string} original HTML sent to the AI.
 * @param {string} result   HTML returned by the AI.
 */
export function fit( original, result ) {
	const body = parse( result );
	body.querySelectorAll( BLOCKS ).forEach( ( el ) => {
		if ( el.nextElementSibling ) {
			el.after(
				document.createElement( 'br' ),
				document.createElement( 'br' )
			);
		}
		el.replaceWith( ...el.childNodes );
	} );

	restoreLinks( original, body );
	return body.innerHTML.trim();
}

/**
 * Whole paragraphs, headings, lists and quotes, with the attributes they had.
 *
 * @param {string} original HTML sent to the AI.
 * @param {string} result   HTML returned by the AI.
 */
export function fitBlocks( original, result ) {
	const body = parse( result );
	let paragraph = null;
	[ ...body.childNodes ].forEach( ( node ) => {
		if ( node.matches?.( BLOCKS ) ) {
			paragraph = null;
		} else if ( paragraph || node.textContent.trim() ) {
			if ( ! paragraph ) {
				paragraph = document.createElement( 'p' );
				node.before( paragraph );
			}
			paragraph.append( node );
		}
	} );
	restoreLinks( original, body );

	const before = [ ...parse( original ).children ];
	const after = [ ...body.children ];
	after.forEach( ( el, index ) => {
		const own = el.id
			? before.find( ( { id } ) => id === el.id )
			: before.length === after.length && before[ index ];
		if ( own && own.tagName === el.tagName ) {
			[ ...own.attributes ].forEach( ( { name, value } ) =>
				el.setAttribute( name, value )
			);
		}
	} );
	return body.innerHTML.trim();
}
