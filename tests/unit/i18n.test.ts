import { describe, expect, it, afterEach } from 'vitest';
import { Carbon, CarbonImmutable, CarbonInterval, CarbonPeriodImmutable, Translator, MessageCatalogue, registerLocale, setLocaleLoader, hasLocale, Language } from '../../src/index.js';
import { selectMessage, pluralizationRule, normalizeLocale, strtr } from '../../src/i18n/Translator.js';
import { pcreSourceToJs, pcreToRegExp } from '../../src/i18n/pcre.js';

afterEach(() => {
  Carbon.setLocale('en');
  setLocaleLoader(null);
});

describe('message selection (Symfony TranslatorTrait)', () => {
  it('explicit intervals win over pipe forms', () => {
    const msg = '{0}none|{1}one|[2,4]few|]4,Inf[many';
    expect([0, 1, 3, 5, 100].map((n) => selectMessage(msg, { '%count%': n }, 'en'))).toEqual(['none', 'one', 'few', 'many', 'many']);
  });
  it('pipe forms use the legacy per-language index, not CLDR', () => {
    // Russian: index 0 (1, 21…), 1 (2-4, 22-24…), 2 (others)
    expect([1, 2, 5, 11, 21, 22, 25].map((n) => pluralizationRule(n, 'ru'))).toEqual([0, 1, 2, 2, 0, 1, 2]);
    // Arabic has 6 forms
    expect([0, 1, 2, 3, 11, 100].map((n) => pluralizationRule(n, 'ar'))).toEqual([0, 1, 2, 3, 4, 5]);
    // script suffix stripped before lookup (Carbon MessageFormatterMapper)
    expect(pluralizationRule(2, 'sr_Latn_ME')).toBe(pluralizationRule(2, 'sr'));
  });
  it('strtr replaces longest keys first, without re-replacing', () => {
    expect(strtr(':count :counter', { ':count': 'X', ':counter': 'Y' })).toBe('X Y');
    expect(strtr('ab', { a: 'b', b: 'a' })).toBe('ba');
  });
  it('normalises locale names like Carbon', () => {
    expect(['FR-ca', 'zh-hant', 'sr-latn-me', 'yue_hk'].map(normalizeLocale)).toEqual(['fr_CA', 'zh_Hant', 'sr_Latn_ME', 'yue_HK']);
  });
});

describe('Translator', () => {
  it('global parameters fill parameters that the call does not give', () => {
    const t = new Translator('en');
    t.setMessages('en', { greet: 'Hello :name :x' });
    t.addGlobalParameter(':name', 'World');
    t.addGlobalParameter(':x', '!');
    expect(t.trans('greet', { ':x': '?' })).toBe('Hello World ?');
    expect(t.getGlobalParameters()).toEqual({ ':name': 'World', ':x': '!' });
  });
  it('catalogues expose the fallback chain of loaded locales', () => {
    const t = new Translator('de_AT');
    const c = t.getCatalogue();
    expect(c).toBeInstanceOf(MessageCatalogue);
    expect(c.getLocale()).toBe('de_AT');
    expect(c.has('year')).toBe(true);
    // de_AT ships as a complete file, so "de" is not loaded: its fallback catalogue exists but is empty
    expect(c.getFallbackCatalogue()?.getLocale()).toBe('de');
    expect(c.getFallbackCatalogue()?.defines('year')).toBe(false);
    expect(t.getCatalogues().length).toBe(1);
  });
  it('closure messages get null padding up to their required parameters', () => {
    const t = new Translator('en');
    let seen: unknown[] = [];
    t.setMessages('en', { fn: ((a: unknown, b: unknown) => { seen = [a, b]; return 'ok'; }) as never });
    expect(t.trans('fn', { ':a': 1 })).toBe('ok');
    expect(seen).toEqual([1, null]);
  });
});

describe('locale registry', () => {
  it('registers custom locales', () => {
    registerLocale({ locale: 'xx_TEST', messages: { year: ':count yr|:count yrs', ago: ':time back' } });
    expect(hasLocale('xx_TEST')).toBe(true);
    const d = CarbonImmutable.parse('2026-06-15 12:00', 'UTC').locale('xx_TEST');
    // no "before" message and no fallback locale (Carbon's default is none): the key itself, as in PHP
    expect(d.diffForHumans(d.addYears(2))).toBe('before');
    // Symfony's plural table returns form 0 for a language it does not list ("xx"), as PHP does
    expect(d.subYears(3).diffForHumans()).toBe('3 yr back');
  });
  it('uses a custom loader for unknown locales', () => {
    // ids reach the loader normalised (yy_zz → yy_ZZ; a 3+ letter subtag would become a script: yy_Loaded)
    setLocaleLoader((id) => (id === 'yy_ZZ' ? { locale: id, messages: { 'months.0': 'Primus' } } : null));
    expect(CarbonImmutable.parse('2026-01-05', 'UTC').locale('yy_zz').monthName()).toBe('Primus');
  });
  it('Language metadata', () => {
    const l = new Language('sr_Latn_ME');
    expect([l.getCode(), l.getVariant(), l.getVariantName(), l.getRegion(), l.getIsoName()]).toEqual(['sr', 'Latn', 'Latin', 'ME', 'Serbian']);
    expect(JSON.stringify(l)).toBe(JSON.stringify(l.getIsoDescription()));
  });
});

describe('mutability of locale() (D-24 #7)', () => {
  it('CarbonImmutable / CarbonPeriodImmutable return a copy; PHP mutates the receiver', () => {
    const d = CarbonImmutable.parse('2026-06-15', 'UTC');
    const fr = d.locale('fr');
    expect(fr).not.toBe(d);
    expect([d.locale(), fr.locale()]).toEqual(['en', 'fr']);
    const p = CarbonPeriodImmutable.create('2026-01-01', '2026-01-03');
    expect(p.locale('de')).not.toBe(p);
    expect(p.locale()).toBe('en');
  });
  it('Carbon and CarbonInterval change in place, as in PHP', () => {
    const d = Carbon.parse('2026-06-15', 'UTC');
    expect(d.locale('fr')).toBe(d);
    expect(d.locale()).toBe('fr');
    const i = CarbonInterval.make('PT1H')!;
    expect(i.locale('ru')).toBe(i);
    expect(i.forHumans()).toBe('1 час');
  });
});

describe('PCRE → JS', () => {
  it('escapes braces PCRE reads as literals', () => {
    expect(pcreSourceToJs('{3,4,5,9} bloaz')).toBe('\\{3,4,5,9\\} bloaz');
    expect(pcreSourceToJs('a{2}b{1,}c{2,3}')).toBe('a{2}b{1,}c{2,3}');
    expect(pcreSourceToJs('Σήμερα(?:\\s+{})?')).toBe('Σήμερα(?:\\s+\\{\\})?');
    expect(() => new RegExp(pcreSourceToJs('(?:{1}x|y)'), 'u')).not.toThrow();
  });
  it('converts delimited patterns with flags', () => {
    expect(pcreToRegExp('/^ab$/i')?.test('AB')).toBe(true);
    expect(pcreToRegExp('#x#u')?.flags).toBe('u');
  });
});
