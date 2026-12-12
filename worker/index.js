import template from '../index.html';
import notFoundPage from './404.html';
import { handleRequest } from './handler.js';

function render(guest, headers) {
  // Use one script for the whole name when the Figma subset lacks a letter.
  const fallback = /[^ &?BDHIMOPTVa-fhik-pr-vyzáéíýČčŠš]/u.test(guest.name);
  return new HTMLRewriter()
    .on('head', {
      element(el) {
        if (fallback) el.append('<link rel="stylesheet" href="/great-vibes/400.css">', { html: true });
      },
    })
    .on('script[type="importmap"]', {
      element(el) {
        el.setInnerContent('{"imports":{"three":"/three.module.js"}}', { html: true });
      },
    })
    .on('#guests', {
      element(el) {
        if (fallback) el.setAttribute('data-fallback', '');
        el.setInnerContent(guest.name);
      },
    })
    .on('#response', {
      element(el) { el.setAttribute('data-personalized', ''); },
    })
    .on('#response [data-party]', {
      element(el) { if (!guest.allows_plus_one) el.remove(); },
    })
    .on('#response input', {
      element(el) {
        const name = el.getAttribute('name');
        const answer = name === 'party' ? (guest.party ?? 'couple') : guest[name];
        if (el.getAttribute('type') === 'radio') {
          if (el.getAttribute('value') === answer) el.setAttribute('checked', '');
          else el.removeAttribute('checked');
        } else if (answer) {
          el.setAttribute('value', answer.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;'));
        }
      },
    })
    .transform(new Response(template, { headers }));
}

export default {
  fetch(request, env) { return handleRequest(request, env, render, notFoundPage); },
};
