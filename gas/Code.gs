/**
 * ตัวกลาง AI บน Google Apps Script — เก็บ API key ไว้ใน Script Properties เท่านั้น (ไม่อยู่ใน Git / ไม่อยู่ในหน้าเว็บ)
 *
 * ตั้งค่า (Project Settings → Script properties):
 *   APP_TOKEN          รหัสผ่านที่ตั้งเอง (หน้าเว็บต้องส่งรหัสนี้มาด้วย)  ← จำเป็น
 *   ANTHROPIC_API_KEY  (ไม่บังคับ แต่ต้องมีถ้าจะใช้ช่องพิมพ์สั่ง/อ่านไฟล์)
 *   GEMINI_API_KEY     (ไม่บังคับ)
 *   OPENAI_API_KEY     (ไม่บังคับ)
 * Deploy → New deployment → Web app → Execute as: Me, Who has access: Anyone
 */
var CLAUDE_MODEL = 'claude-sonnet-5-5';
var GEMINI_IMAGE_MODEL = 'gemini-2.5-flash-image';
var OPENAI_IMAGE_MODEL = 'gpt-image-1';

function prop_(k) { return PropertiesService.getScriptProperties().getProperty(k); }
function out_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }

function doGet() { return out_({ ok: true, hint: 'ใช้ POST เท่านั้น' }); }

function doPost(e) {
  try {
    var body = JSON.parse(e.postData.contents);
    var token = prop_('APP_TOKEN');
    if (!token) return out_({ error: 'ยังไม่ได้ตั้ง APP_TOKEN ใน Script properties' });
    if (body.token !== token) return out_({ error: 'รหัสผ่าน (token) ไม่ถูกต้อง' });
    switch (body.action) {
      case 'status':
        return out_({ ok: true, via: 'gas', claude: !!prop_('ANTHROPIC_API_KEY'), gemini: !!prop_('GEMINI_API_KEY'), openai: !!prop_('OPENAI_API_KEY') });
      case 'claude': return out_(claude_(body));
      case 'image': return out_(image_(body));
      default: return out_({ error: 'ไม่รู้จัก action: ' + body.action });
    }
  } catch (err) {
    return out_({ error: String(err && err.message || err) });
  }
}

function fetchJson_(url, opts) {
  opts.muteHttpExceptions = true;
  var r = UrlFetchApp.fetch(url, opts);
  var txt = r.getContentText();
  var data; try { data = JSON.parse(txt); } catch (x) { data = { raw: txt }; }
  if (r.getResponseCode() >= 300) {
    throw new Error((data.error && (data.error.message || data.error)) || ('HTTP ' + r.getResponseCode() + ' ' + txt.slice(0, 200)));
  }
  return data;
}

function claude_(b) {
  var key = prop_('ANTHROPIC_API_KEY');
  if (!key) throw new Error('ยังไม่ได้ใส่ ANTHROPIC_API_KEY ใน Script properties');
  var data = fetchJson_('https://api.anthropic.com/v1/messages', {
    method: 'post', contentType: 'application/json',
    headers: { 'x-api-key': key, 'anthropic-version': '2023-06-01' },
    payload: JSON.stringify({ model: CLAUDE_MODEL, max_tokens: b.maxTokens || 8000, system: b.system, messages: b.messages })
  });
  var text = (data.content || []).map(function (c) { return c.type === 'text' ? c.text : ''; }).join('');
  return { text: text };
}

function image_(b) {
  if (b.provider === 'gemini') {
    var gk = prop_('GEMINI_API_KEY');
    if (!gk) throw new Error('ยังไม่ได้ใส่ GEMINI_API_KEY ใน Script properties');
    var parts = [{ text: b.prompt }];
    if (b.refImage) parts.push({ inline_data: { mime_type: b.refImage.mime, data: b.refImage.data } });
    var d = fetchJson_('https://generativelanguage.googleapis.com/v1beta/models/' + GEMINI_IMAGE_MODEL + ':generateContent', {
      method: 'post', contentType: 'application/json', headers: { 'x-goog-api-key': gk },
      payload: JSON.stringify({ contents: [{ parts: parts }], generationConfig: { responseModalities: ['IMAGE'], imageConfig: { aspectRatio: b.aspect } } })
    });
    var ps = (d.candidates && d.candidates[0] && d.candidates[0].content && d.candidates[0].content.parts) || [];
    for (var i = 0; i < ps.length; i++) {
      var inl = ps[i].inlineData || ps[i].inline_data;
      if (inl) return { image: inl.data, mime: inl.mimeType || inl.mime_type || 'image/png' };
    }
    throw new Error('Gemini ไม่ส่งภาพกลับมา (อาจถูกกรองเนื้อหา) ลองกดสุ่มใหม่');
  }
  if (b.provider === 'openai') {
    var ok = prop_('OPENAI_API_KEY');
    if (!ok) throw new Error('ยังไม่ได้ใส่ OPENAI_API_KEY ใน Script properties');
    var size = b.aspect === '1:1' ? '1024x1024' : '1024x1536';
    var res;
    if (b.refImage) {
      var blob = Utilities.newBlob(Utilities.base64Decode(b.refImage.data), b.refImage.mime, 'ref.png');
      res = fetchJson_('https://api.openai.com/v1/images/edits', {
        method: 'post', headers: { Authorization: 'Bearer ' + ok },
        payload: { model: OPENAI_IMAGE_MODEL, prompt: b.prompt, size: size, image: blob }
      });
    } else {
      res = fetchJson_('https://api.openai.com/v1/images/generations', {
        method: 'post', contentType: 'application/json', headers: { Authorization: 'Bearer ' + ok },
        payload: JSON.stringify({ model: OPENAI_IMAGE_MODEL, prompt: b.prompt, size: size, n: 1 })
      });
    }
    var b64 = res.data && res.data[0] && res.data[0].b64_json;
    if (!b64) throw new Error('OpenAI ไม่ส่งภาพกลับมา');
    return { image: b64, mime: 'image/png' };
  }
  throw new Error('ไม่รู้จักผู้ให้บริการสร้างภาพ: ' + b.provider);
}
