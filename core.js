/* Matching rows across two tables on a key column. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.SHEETMERGE = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function normalizeKey(value, options) {
    options = options || {};
    var s = String(value == null ? '' : value);
    if (options.trim !== false) s = s.trim();
    if (options.ignoreSpaces) s = s.replace(/\s+/g, ' ');
    if (options.ignoreCase !== false) s = s.toLowerCase();
    return s;
  }

  function headerNames(rows) {
    return (rows && rows[0] ? rows[0] : []).map(function (name, i) {
      return String(name == null || name === '' ? 'column ' + (i + 1) : name);
    });
  }

  function valueCount(rows, index) {
    var count = 0;
    for (var r = 1; r < rows.length; r++) {
      if (String(rows[r][index] == null ? '' : rows[r][index]).trim() !== '') count++;
    }
    return count;
  }

  /**
   * left and right are arrays of rows, first row is the header.
   * options: leftKey, rightKey (column indexes), carry (right column indexes to bring over),
   * join ('left' or 'inner'), trim, ignoreCase, ignoreSpaces.
   */
  function merge(left, right, options) {
    options = options || {};
    var leftKey = options.leftKey || 0;
    var rightKey = options.rightKey || 0;
    var carry = options.carry || [];
    var join = options.join === 'inner' ? 'inner' : 'left';
    var settings = {
      trim: options.trim !== false,
      ignoreCase: options.ignoreCase !== false,
      ignoreSpaces: !!options.ignoreSpaces
    };

    var leftHead = left[0] || [];
    var rightHead = right[0] || [];
    var headers = leftHead.slice();
    var taken = {};
    headers.forEach(function (name) { taken[String(name).toLowerCase()] = true; });

    carry.forEach(function (index) {
      var name = String(rightHead[index] == null || rightHead[index] === '' ? 'column ' + (index + 1) : rightHead[index]);
      var label = name;
      if (taken[label.toLowerCase()]) label = name + ' (second file)';
      taken[label.toLowerCase()] = true;
      headers.push(label);
    });

    var index = {};
    var duplicateKeys = [];
    for (var r = 1; r < right.length; r++) {
      var key = normalizeKey(right[r][rightKey], settings);
      if (key === '') continue;
      if (Object.prototype.hasOwnProperty.call(index, key)) {
        if (duplicateKeys.indexOf(key) === -1) duplicateKeys.push(key);
        continue;
      }
      index[key] = r;
    }

    var rows = [headers];
    var matched = 0, unmatched = [], blankKeys = 0;

    for (var l = 1; l < left.length; l++) {
      var leftRow = left[l].slice();
      while (leftRow.length < leftHead.length) leftRow.push('');
      var leftValue = normalizeKey(left[l][leftKey], settings);
      var hit = (leftValue !== '' && Object.prototype.hasOwnProperty.call(index, leftValue)) ? index[leftValue] : -1;

      if (hit === -1) {
        if (join === 'inner') continue;
        if (leftValue === '') blankKeys++;
        else unmatched.push(left[l]);
        for (var c = 0; c < carry.length; c++) leftRow.push('');
      } else {
        matched++;
        for (var c2 = 0; c2 < carry.length; c2++) {
          var value = right[hit][carry[c2]];
          leftRow.push(value == null ? '' : value);
        }
      }
      rows.push(leftRow);
    }

    return {
      headers: headers,
      rows: rows,
      matched: matched,
      unmatched: unmatched,
      unmatchedCount: unmatched.length,
      blankKeys: blankKeys,
      duplicateKeys: duplicateKeys
    };
  }

    // Reading the bytes of a file the person dropped in. UTF-8 first, then the two byte order
  // marks that mean UTF-16 - which is what Excel's "Unicode Text" export writes, and the export
  // Arabic speakers reach for because it is the one that keeps Arabic intact. Without this the
  // UTF-16 file falls through to the code-page guess and every character arrives as garbage.
  // Scores a decoding: Arabic letters and ordinary printable text count in its favour,
  // control characters and replacement characters count hard against it.
  function badness(text) {
    var bad = 0, good = 0, n = text.length;
    for (var i = 0; i < n; i++) {
      var c = text.charCodeAt(i);
      if (c === 0 || (c < 0x20 && c !== 9 && c !== 10 && c !== 13) || c === 0xFFFD) { bad++; continue; }
      if (c < 0x7F) { good++; continue; }
      if ((c >= 0x0600 && c <= 0x06FF) || (c >= 0xFB50 && c <= 0xFEFF)) { good += 2; continue; }
      if ((c >= 0x00A0 && c <= 0x024F) || (c >= 0x2000 && c <= 0x206F) || (c >= 0x0600 && c <= 0x065F)) { good++; continue; }
      if (c === 0x20AC || c === 0x2018 || c === 0x2019 || c === 0x201C || c === 0x201D || c === 0x2013 || c === 0x2014) { good++; continue; }
      // Anything else - CJK, Hangul, private use, symbols - is what a single-byte Arabic file
      // turns into when it is read as UTF-16, so it counts against the reading.
      bad += 2;
    }
    return { bad: bad, score: good - bad * 4 };
  }

  function decodeBytes(bytes) {
    var b = bytes || new Uint8Array(0);
    if (!b.length) return { text: '', encoding: 'utf-8' };
    if (b.length >= 2 && b[0] === 0xFF && b[1] === 0xFE) {
      return { text: new TextDecoder('utf-16le').decode(b.subarray(2)), encoding: 'utf-16le' };
    }
    if (b.length >= 2 && b[0] === 0xFE && b[1] === 0xFF) {
      return { text: new TextDecoder('utf-16be').decode(b.subarray(2)), encoding: 'utf-16be' };
    }
    // No byte order mark. Excel and several ERP exports write UTF-16 without one, and an
    // Arabic file in that shape is mostly ASCII bytes in the low position plus 0x06 in the
    // high one, so a NUL count alone does not catch it and UTF-8 "succeeds" on the noise.
    // Decode every plausible way and keep the one with the fewest control characters.
    var evenNul = 0, oddNul = 0, pairs = 0;
    for (var i = 0; i + 1 < b.length; i += 2) {
      pairs++;
      if (b[i] === 0) evenNul++;
      if (b[i + 1] === 0) oddNul++;
    }
    if (pairs > 4 && oddNul > pairs * 0.6) return { text: new TextDecoder('utf-16le').decode(b), encoding: 'utf-16le' };
    if (pairs > 4 && evenNul > pairs * 0.6) return { text: new TextDecoder('utf-16be').decode(b), encoding: 'utf-16be' };

    var candidates = [];
    if (pairs > 4 && b.length % 2 === 0) {
      try {
        var le = new TextDecoder('utf-16le').decode(b);
        var sl = badness(le);
        candidates.push({ encoding: 'utf-16le', text: le, bad: sl.bad, score: sl.score });
      } catch (error) { /* ignore */ }
      try {
        var be = new TextDecoder('utf-16be').decode(b);
        var sb = badness(be);
        candidates.push({ encoding: 'utf-16be', text: be, bad: sb.bad, score: sb.score });
      } catch (error) { /* ignore */ }
    }
    var utf8 = null;
    try {
      var u = new TextDecoder('utf-8', { fatal: true }).decode(b);
      var su = badness(u);
      utf8 = { encoding: 'utf-8', text: u, bad: su.bad, score: su.score };
    } catch (error) { /* not UTF-8 */ }
    if (utf8) candidates.push(utf8);

    if (candidates.length) {
      var best = candidates[0];
      for (var k = 1; k < candidates.length; k++) {
        // A UTF-16 reading wins only if it scores strictly better, so ordinary UTF-8 text
        // that happens to be even-length is never pulled into UTF-16 by a tie.
        if (candidates[k].score > best.score) best = candidates[k];
      }
      if (best.bad === 0 || best.encoding === 'utf-8') return { text: best.text, encoding: best.encoding };
      // every reading has control characters: fall through to the legacy single-byte path
    }
    var high = 0, run = 0, longestRun = 0;
    for (var j = 0; j < b.length; j++) {
      if (b[j] < 0x80) { run = 0; continue; }
      high++;
      run++;
      if (run > longestRun) longestRun = run;
    }
    var encoding = high && longestRun >= 2 ? 'windows-1256' : 'windows-1252';
    return { text: new TextDecoder(encoding).decode(b), encoding: encoding };
  }

return {
    normalizeKey: normalizeKey,
    headerNames: headerNames,
    valueCount: valueCount,
    merge: merge,
    decodeBytes: decodeBytes
  };
});
