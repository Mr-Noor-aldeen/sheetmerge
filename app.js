(function () {
  'use strict';

  var $ = function (id) { return document.getElementById(id); };

  var SAMPLE_LEFT = [
    'order_id,email,amount',
    '1001,ana@example.com,120',
    '1002,ben@example.com,340',
    '1003,nobody@example.com,55',
    '1004,chiara@example.com,910'
  ].join('\n');

  var SAMPLE_RIGHT = [
    'email,company,country,plan',
    'ana@example.com,Ruiz Studio,Spain,starter',
    'ben@example.com,Carter Ltd,United Kingdom,team',
    'chiara@example.com,Rossi Srl,Italy,starter'
  ].join('\n');

  var state = {
    left: null,
    right: null,
    output: null
  };

  function parse(text) {
    var rows = [];
    var delimiter = ',';
    var firstLine = String(text).split(/\r?\n/)[0] || '';
    var counts = [[',', 0], [';', 0], ['\t', 0]];
    counts.forEach(function (pair) { pair[1] = firstLine.split(pair[0]).length - 1; });
    counts.sort(function (a, b) { return b[1] - a[1]; });
    if (counts[0][1] > 0) delimiter = counts[0][0];

    var row = [], field = '', inQuotes = false, i = 0;
    var source = String(text).replace(/^\uFEFF/, '');
    while (i < source.length) {
      var ch = source[i];
      if (inQuotes) {
        if (ch === '"') {
          if (source[i + 1] === '"') { field += '"'; i += 2; continue; }
          inQuotes = false; i++; continue;
        }
        field += ch; i++; continue;
      }
      if (ch === '"' && field === '') { inQuotes = true; i++; continue; }
      if (ch === delimiter) { row.push(field); field = ''; i++; continue; }
      if (ch === '\n') { row.push(field); rows.push(row); row = []; field = ''; i++; continue; }
      if (ch === '\r') { i++; continue; }
      field += ch; i++;
    }
    if (field !== '' || row.length) { row.push(field); rows.push(row); }
    return rows;
  }

  function describe(rows) {
    var head = SHEETMERGE.headerNames(rows);
    var bodyRows = Math.max(0, rows.length - 1);
    return '<strong class="small">' + head.length + (head.length === 1 ? ' column, ' : ' columns, ') + bodyRows + (bodyRows === 1 ? ' row' : ' rows') + '</strong>' +
      '<div class="small muted mono" style="margin-top:6px;word-break:break-word">' + head.map(escapeHtml).join(' &middot; ') + '</div>';
  }

  function setSide(side, text) {
    var rows = parse(text);
    if (!rows.length) { alert('That file is empty.'); return; }
    state[side] = rows;
    var box = $('loaded-' + side);
    box.innerHTML = describe(rows);
    box.classList.remove('hidden');
    $('drop-' + side).classList.add('hidden');
    if (state.left && state.right) buildOptions();
  }

  function buildOptions() {
    var leftHead = SHEETMERGE.headerNames(state.left);
    var rightHead = SHEETMERGE.headerNames(state.right);

    fillSelect('key-left', leftHead, guessKey(leftHead));
    fillSelect('key-right', rightHead, guessKey(rightHead));

    var carry = $('carry');
    carry.innerHTML = '';
    rightHead.forEach(function (name, index) {
      if (index === Number($('key-right').value)) return;
      var label = document.createElement('label');
      var box = document.createElement('input');
      box.type = 'checkbox';
      box.value = String(index);
      box.checked = true;
      box.setAttribute('data-name', name);
      label.appendChild(box);
      label.appendChild(document.createTextNode(name));
      carry.appendChild(label);
    });

    $('options').classList.remove('hidden');
    $('result').classList.remove('hidden');
    render();
  }

  function guessKey(headers) {
    var wanted = ['email', 'e-mail', 'emailaddress', 'id', 'customerid', 'sku', 'key', 'code', 'orderid'];
    for (var w = 0; w < wanted.length; w++) {
      for (var i = 0; i < headers.length; i++) {
        var normalized = String(headers[i]).toLowerCase().replace(/[^a-z0-9]/g, '');
        if (normalized === wanted[w]) return i;
      }
    }
    return 0;
  }

  function fillSelect(id, headers, selected) {
    var select = $(id);
    select.innerHTML = '';
    headers.forEach(function (name, index) {
      var option = document.createElement('option');
      option.value = String(index);
      option.textContent = name;
      if (index === selected) option.selected = true;
      select.appendChild(option);
    });
  }

  function render() {
    var leftKey = Number($('key-left').value);
    var rightKey = Number($('key-right').value);
    var carry = [];
    Array.prototype.forEach.call($('carry').querySelectorAll('input'), function (box) {
      if (box.checked) carry.push(Number(box.value));
    });

    var join = 'left';
    Array.prototype.forEach.call(document.querySelectorAll('input[name=join]'), function (radio) {
      if (radio.checked) join = radio.value;
    });

    var result = SHEETMERGE.merge(state.left, state.right, {
      leftKey: leftKey,
      rightKey: rightKey,
      carry: carry,
      join: join,
      ignoreCase: $('opt-case').checked,
      ignoreSpaces: $('opt-spaces').checked
    });

    var parts = [];
    parts.push('<span class="count">' + result.matched + '</span> ' + (result.matched === 1 ? 'row' : 'rows') + ' found a match');
    if (result.unmatchedCount) parts.push('<span class="count">' + result.unmatchedCount + '</span> did not');
    if (result.blankKeys) parts.push('<span class="count">' + result.blankKeys + '</span> had an empty key');
    var writtenRows = Math.max(0, result.rows.length - 1);
    parts.push('<span class="count">' + writtenRows + '</span> ' + (writtenRows === 1 ? 'row' : 'rows') + ' written');
    $('summary').innerHTML = parts.join('. ') + '.';

    var warnings = '';
    if (result.duplicateKeys.length) {
      warnings += '<div class="warn">' + result.duplicateKeys.length + ' key' + (result.duplicateKeys.length === 1 ? ' appears' : 's appear') +
        ' more than once in the second file. The first row for each was used, so check these before you rely on the result: <span class="mono">' +
        result.duplicateKeys.slice(0, 5).map(escapeHtml).join(', ') + '</span>' +
        (result.duplicateKeys.length > 5 ? ' and ' + (result.duplicateKeys.length - 5) + ' more' : '') + '.</div>';
    }
    if (result.unmatchedCount) {
      var sample = result.unmatched.slice(0, 3).map(function (row) { return row[leftKey]; });
      warnings += '<div class="warn">No match for ' + sample.map(escapeHtml).join(', ') +
        (result.unmatchedCount > 3 ? ' and ' + (result.unmatchedCount - 3) + ' others' : '') +
        '. Those rows are kept with empty columns.</div>';
    }
    $('warnings').innerHTML = warnings;

    var html = '<tr>' + result.headers.map(function (name) { return '<th>' + escapeHtml(name) + '</th>'; }).join('') + '</tr>';
    var limit = Math.min(result.rows.length, 9);
    for (var r = 1; r < limit; r++) {
      html += '<tr>' + result.rows[r].map(function (cell) { return '<td class="mono">' + escapeHtml(cell) + '</td>'; }).join('') + '</tr>';
    }
    $('preview').innerHTML = html;

    state.output = toCSV(result.rows);
  }

  function toCSV(rows) {
    var lines = rows.map(function (row) {
      return row.map(function (cell) {
        var s = String(cell == null ? '' : cell);
        return /[",\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
      }).join(',');
    });
    return '\uFEFF' + lines.join('\r\n') + '\r\n';
  }

  function save() {
    if (!state.output) return;
    var blob = new Blob([state.output], { type: 'text/csv;charset=utf-8' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = 'merged.csv';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 2000);
  }

  function escapeHtml(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function wireDrop(side) {
    var drop = $('drop-' + side);
    var input = $('file-' + side);
    drop.addEventListener('click', function () { input.click(); });
    drop.addEventListener('dragover', function (e) { e.preventDefault(); drop.classList.add('hot'); });
    drop.addEventListener('dragleave', function () { drop.classList.remove('hot'); });
    drop.addEventListener('drop', function (e) {
      e.preventDefault();
      drop.classList.remove('hot');
      if (e.dataTransfer.files && e.dataTransfer.files[0]) read(e.dataTransfer.files[0], side);
    });
    input.addEventListener('change', function () {
      if (this.files && this.files[0]) read(this.files[0], side);
    });
  }

  // Reads a file as text. UTF-8 first, and only when the bytes are not valid UTF-8 does it
  // fall back: Windows-1256 when the high bytes look Arabic, Windows-1252 otherwise.
  // Reads a file as text. The sniffing lives in core.js so it can be tested: UTF-8
  // first, then the UTF-16 byte order marks Excel writes, then the code-page guess.
  function readFileText(file, done) {
    var reader = new FileReader();
    reader.onload = function () {
      var result = SHEETMERGE.decodeBytes(new Uint8Array(reader.result));
      done(result.text, result.encoding);
    };
    reader.readAsArrayBuffer(file);
  }

  function showEncoding(encoding) {
    var note = $('encoding-note');
    if (!note) return;
    if (encoding === 'utf-8') {
      note.textContent = '';
      note.classList.add('hidden');
      return;
    }
    note.textContent = 'Read as ' + encoding + '. If the text looks wrong, save the file as CSV UTF-8 and load it again.';
    note.classList.remove('hidden');
  }

  function read(file, side) {
    readFileText(file, function (text, encoding) {
      showEncoding(encoding);
      setSide(side, text);
    });
  }

  wireDrop('left');
  wireDrop('right');

  ['left', 'right'].forEach(function (side) {
    var toggle = $('paste-toggle-' + side);
    var box = $('paste-box-' + side);
    var area = $('paste-' + side);
    toggle.addEventListener('click', function () {
      box.classList.toggle('hidden');
      if (!box.classList.contains('hidden')) area.focus();
    });
    $('paste-go-' + side).addEventListener('click', function () {
      if (!area.value.trim()) { alert('Paste the CSV first.'); return; }
      setSide(side, area.value);
    });
  });

  $('sample').addEventListener('click', function () {
    setSide('left', SAMPLE_LEFT);
    setSide('right', SAMPLE_RIGHT);
  });

  ['key-left', 'key-right', 'opt-case', 'opt-spaces'].forEach(function (id) {
    $(id).addEventListener('change', function () {
      if (id === 'key-right') refreshCarry();
      if (state.left && state.right) render();
    });
  });

  function refreshCarry() {
    var rightKey = Number($('key-right').value);
    var boxes = $('carry').querySelectorAll('input');
    Array.prototype.forEach.call(boxes, function (box) {
      var index = Number(box.value);
      var label = box.parentNode;
      if (index === rightKey) {
        box.checked = false;
        box.disabled = true;
        label.style.opacity = '.45';
      } else {
        box.disabled = false;
        label.style.opacity = '1';
      }
    });
  }

  $('carry').addEventListener('change', function () {
    if (state.left && state.right) render();
  });
  Array.prototype.forEach.call(document.querySelectorAll('input[name=join]'), function (radio) {
    radio.addEventListener('change', function () { if (state.left && state.right) render(); });
  });
  $('download').addEventListener('click', save);
  $('reset').addEventListener('click', function () {
    state.left = null;
    state.right = null;
    state.output = null;
    $('options').classList.add('hidden');
    $('result').classList.add('hidden');
    $('loaded-left').classList.add('hidden');
    $('loaded-right').classList.add('hidden');
    $('drop-left').classList.remove('hidden');
    $('drop-right').classList.remove('hidden');
    $('file-left').value = '';
    ['left', 'right'].forEach(function (side) {
      $('paste-' + side).value = '';
      $('paste-box-' + side).classList.add('hidden');
    });
    $('file-right').value = '';
    window.scrollTo({ top: 0, behavior: 'smooth' });
  });
})();
