/* Reddit ad filter for Loon v2.1.0 (2026-12-11)
 * Based on ubikore/ios-proxy-scripts Reddit QX v1.2.0;
 * reviewed against iKeLee Reddit_remove_ads.jq (2024-12-02).
 * Ads only. No account, NSFW, preference or commentsPageAds overrides.
 */
(function () {
  'use strict';
  var removed = 0;
  function object(v) { return v !== null && typeof v === 'object' && !Array.isArray(v); }
  function explicitAd(v) {
    return object(v) && (v.__typename === 'AdPost' || v.__typename === 'PromotedPost');
  }
  function isAd(v) {
    if (!object(v)) return false;
    return explicitAd(v) || v.__typename === 'AdMetadataCell' || !!v.adPayload ||
      v.isAdPost === true || v.isSponsored === true || v.isPromoted === true ||
      (Array.isArray(v.cells) && v.cells.some(isAd)) || isAd(v.post);
  }
  // Match before visiting descendants, so an ad edge is removed as a unit.
  // Outside edges, remove only explicit ad-post objects in arrays, not arbitrary
  // objects/keys carrying an ad-related flag. Preserve nulls and pagination fields.
  function clean(v) {
    if (Array.isArray(v)) {
      for (var i = v.length - 1; i >= 0; --i) {
        if (explicitAd(v[i])) { v.splice(i, 1); removed++; }
        else clean(v[i]);
      }
    } else if (object(v)) {
      Object.keys(v).forEach(function (key) {
        var child = v[key];
        if (key === 'edges' && Array.isArray(child)) {
          v[key] = child.filter(function (edge) {
            var drop = object(edge) && (isAd(edge.node) || explicitAd(edge));
            if (drop) removed++;
            return !drop;
          });
        }
        clean(v[key]);
      });
    }
  }
  function header(headers, name) {
    var keys = Object.keys(headers || {});
    for (var i = 0; i < keys.length; i++) {
      if (keys[i].toLowerCase() === name) return String(headers[keys[i]] || '');
    }
    return '';
  }
  // Keep the existing response-stage Ads suppression, but recognize a token
  // instead of any case-insensitive substring (e.g. Threads / Downloads).
  function adOperation(name) {
    return /(?:^|[_-])ads(?:$|[_-])|^ads[A-Z]|Ads(?:$|[A-Z0-9_-])|(?:^|[_-])ADS(?:$|[_-])/.test(name);
  }
  function rewriteJson(text) {
    var parsed = JSON.parse(text);
    var before = removed;
    clean(parsed);
    return removed === before ? text : JSON.stringify(parsed);
  }
  function byteLength(s) {
    // UTF-8 bytes, including surrogate pairs, without relying on Node APIs.
    var n = 0;
    for (var i = 0; i < s.length; i++) {
      var c = s.charCodeAt(i);
      if (c < 128) n++;
      else if (c < 2048) n += 2;
      else if (c >= 0xD800 && c <= 0xDBFF && i + 1 < s.length &&
        s.charCodeAt(i+1) >= 0xDC00 && s.charCodeAt(i+1) <= 0xDFFF) { n += 4; i++; }
      else n += 3;
    }
    return n;
  }
  function rewriteMultipart(body, contentType) {
    var m = /(?:^|;)\s*boundary\s*=\s*(?:"([^"\r\n]+)"|([^;\s]+))/i.exec(contentType);
    if (!m) throw new Error('missing multipart boundary');
    var boundary = m[1] || m[2];
    var escaped = boundary.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    // Retain each boundary delimiter and line ending verbatim.
    var delimiter = new RegExp('(^|\\r?\\n)(--' + escaped + '(?:--)?[ \\t]*(?:\\r?\\n|$))', 'g');
    var pieces = body.split(delimiter);
    var count = 0, closed = false;
    for (var i = 2; i < pieces.length; i += 3) {
      var line = pieces[i];
      if (line.indexOf('--' + boundary + '--') === 0) {
        if (i + 2 !== pieces.length) throw new Error('unexpected boundary after close');
        closed = true; break;
      }
      var part = pieces[i+1];
      var sep = /\r?\n\r?\n/.exec(part);
      if (!sep) throw new Error('missing part headers');
      var headers = part.slice(0, sep.index);
      var payload = part.slice(sep.index + sep[0].length);
      if (!/^content-type:\s*application\/(?:json|graphql-response\+json)\b/im.test(headers)) throw new Error('non-JSON part');
      if (/^content-(?:transfer-)?encoding:\s*(?!identity\b|8bit\b|binary\b|7bit\b)\S/im.test(headers)) throw new Error('encoded part');
      var next = rewriteJson(payload);
      if (next !== payload) {
        headers = headers.replace(/^(content-length:[ \t]*)\d+([ \t]*)$/im, function (_, a, b) { return a + byteLength(next) + b; });
        pieces[i+1] = headers + sep[0] + next;
      }
      count++;
    }
    if (!closed || !count) throw new Error('incomplete multipart');
    return pieces.join('');
  }
  try {
    var response = $response;
    var status = response.statusCode || response.status;
    if (typeof status === 'string') {
      var match = /(?:^|\s)(\d{3})(?:\s|$)/.exec(status);
      status = match ? Number(match[1]) : null;
    }
    if (typeof status === 'number' && status !== 200) return $done({});
    var body = response.body;
    if (typeof body !== 'string' || !body.trim()) return $done({});
    var ct = header(response.headers, 'content-type');
    var op = header(typeof $request === 'undefined' ? {} : $request.headers, 'x-apollo-operation-name');
    var multipart = /multipart\/mixed/i.test(ct);
    var output;
    // Any escaped ASCII marker could have a different spelling in the wire JSON.
    // Fall back whenever a unicode escape is present; dedicated ad operations
    // and multipart responses always use the original code path.
    if (!multipart && !adOperation(op) &&
        !/AdPost|PromotedPost|AdMetadataCell|adPayload|isAdPost|isSponsored|isPromoted|\\u/i.test(body)) {
      return $done({});
    }
    // Validate body before suppressing a dedicated ad query. Do not turn a
    // multipart response into invalid JSON or hide GraphQL errors.
    if (multipart) {
      output = rewriteMultipart(body, ct);
    } else {
      var parsed = JSON.parse(body);
      if (adOperation(op) && object(parsed) && !parsed.errors) {
        return $done({body: '{}'});
      }
      var before = removed;
      clean(parsed);
      output = removed === before ? body : JSON.stringify(parsed);
    }
    if (removed) {
      return $done({body: output});
    }
    $done({});
  } catch (e) {
    // Fail open: never return a partially rewritten or invalid response.
    console.log('[Reddit Loon] unchanged: ' + e.message);
    $done({});
  }
}());
