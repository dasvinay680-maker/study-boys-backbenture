import test from 'node:test';
import assert from 'node:assert/strict';
import {
  cleanForSpeech,
  splitIntoSpeechChunks,
  pickBestIndianVoice,
  getSpeechLangCode,
  classifyMicError,
  computeAudioLevel,
} from './voiceHelpers';

test('getSpeechLangCode maps Hindi and Hinglish to hi-IN and English to en-IN', () => {
  assert.equal(getSpeechLangCode('Hindi'), 'hi-IN');
  assert.equal(getSpeechLangCode('Hinglish'), 'hi-IN');
  assert.equal(getSpeechLangCode('English'), 'en-IN');
});

test('cleanForSpeech strips markdown formatting and symbols cleanly', () => {
  const raw = '## Photosynthesis\n- **Plants** use *sunlight* and `CO2`.\n1. They make glucose.';
  assert.equal(cleanForSpeech(raw), 'Photosynthesis Plants use sunlight and CO2. They make glucose.');
});

test('splitIntoSpeechChunks chunks long English and Hindi text by sentence boundaries', () => {
  const hindi =
    'प्रकाश संश्लेषण वह प्रक्रिया है जिससे पौधे अपना भोजन बनाते हैं। इसमें सूर्य के प्रकाश और क्लोरोफिल की मदद ली जाती है। पत्तियां पौधे की रसोई की तरह काम करती हैं।';
  const chunks = splitIntoSpeechChunks(hindi, 90);
  assert.ok(chunks.length >= 2);
  assert.ok(chunks.every((c) => c.length <= 95));
  assert.equal(chunks.join(' '), cleanForSpeech(hindi));
});

test('pickBestIndianVoice prefers Indian hi-IN and en-IN voices', () => {
  const voices = [
    { name: 'English US', lang: 'en-US', default: true },
    { name: 'Google हिन्दी', lang: 'hi-IN' },
    { name: 'Microsoft Heera', lang: 'en-IN' },
  ];
  assert.equal(pickBestIndianVoice(voices, 'hi-IN')?.name, 'Google हिन्दी');
  assert.equal(pickBestIndianVoice(voices, 'en-IN')?.name, 'Microsoft Heera');
});

test('classifyMicError detects iframe mic restriction and produces actionable guidance', () => {
  const iframeBlocked = classifyMicError('NotAllowedError', true);
  assert.equal(iframeBlocked.blocked, true);
  assert.equal(iframeBlocked.inIframe, true);
  assert.match(iframeBlocked.message, /full browser tab/i);

  const normalBlocked = classifyMicError('not-allowed', false);
  assert.equal(normalBlocked.blocked, true);
  assert.equal(normalBlocked.inIframe, false);
});

test('computeAudioLevel returns 0 for silence and bounded 0..1 for signal', () => {
  assert.equal(computeAudioLevel(new Float32Array(128)), 0);
  const loud = new Float32Array(128).fill(0.5);
  assert.equal(computeAudioLevel(loud), 1);
});
