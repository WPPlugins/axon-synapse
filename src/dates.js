// Days as `YYYY-MM-DD`, in the browser's calendar.
const pad = ( n ) => String( n ).padStart( 2, '0' );

export const isoDate = ( d ) =>
	`${ d.getFullYear() }-${ pad( d.getMonth() + 1 ) }-${ pad( d.getDate() ) }`;

export function inFuture( { days = 0, months = 0, years = 0 } ) {
	const d = new Date();
	d.setFullYear(
		d.getFullYear() + years,
		d.getMonth() + months,
		d.getDate() + days
	);
	return isoDate( d );
}

/**
 * Readable day in the language of the admin.
 *
 * @param {string} iso Day or timestamp starting with `YYYY-MM-DD`.
 */
export function longDay( iso ) {
	const [ y, m, d ] = iso.slice( 0, 10 ).split( '-' ).map( Number );
	return new Date( y, m - 1, d ).toLocaleDateString(
		document.documentElement.lang || undefined,
		{ day: 'numeric', month: 'long', year: 'numeric' }
	);
}
