/**
 * An article written as plain HTML, turned into blocks.
 */
import { rawHandler } from '@wordpress/blocks';

import { parse, plain } from './text';

/**
 * Blocks of an article written as plain HTML. WordPress drops the `id` of the
 * headings when converting, and the table of contents links to them.
 *
 * @param {string} html HTML of the article.
 */
export function toBlocks( html ) {
	const headings = [
		...parse( html ).querySelectorAll( 'h1, h2, h3, h4, h5, h6' ),
	];
	const restore = ( blocks ) =>
		blocks.map( ( block ) => {
			const innerBlocks = restore( block.innerBlocks );
			if ( block.name !== 'core/heading' ) {
				return { ...block, innerBlocks };
			}
			const text = plain( String( block.attributes.content ) );
			const index = headings.findIndex(
				( h ) => plain( h.innerHTML ) === text
			);
			const [ heading ] = index < 0 ? [] : headings.splice( index, 1 );
			return heading?.id
				? {
						...block,
						attributes: {
							...block.attributes,
							anchor: heading.id,
						},
				  }
				: block;
		} );
	return restore( rawHandler( { HTML: html } ) );
}
