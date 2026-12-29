/**
 * JSX runtime on top of WordPress' own React: `react-jsx-runtime` is only
 * registered since WordPress 6.6 and the plugin supports 6.5.
 */
import { createElement, Fragment } from '@wordpress/element';

function jsx( type, { children, ...props }, key ) {
	if ( key !== undefined ) {
		props.key = key;
	}
	return children === undefined
		? createElement( type, props )
		: createElement( type, props, children );
}

function jsxs( type, { children, ...props }, key ) {
	if ( key !== undefined ) {
		props.key = key;
	}
	return createElement( type, props, ...children );
}

export { Fragment, jsx, jsxs };
