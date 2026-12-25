/** Carbon\Language (data: Carbon List/languages.php + regions.php → src/data/languages.json). */
import { pinClassName } from '../core/classNames.js';
import data from '../data/languages.json' with { type: 'json' };

type Names = { isoName: string; nativeName: string };
const LANGS = (data as unknown as { languages: Record<string, Names> }).languages;
const REGIONS = (data as unknown as { regions: Record<string, string> }).regions;

export class Language {
  protected id: string;
  protected code: string;
  protected variant: string | null = null;
  protected region: string | null = null;
  protected names: Names | null = null;
  protected isoName: string | null = null;
  protected nativeName: string | null = null;

  constructor(id: string) {
    this.id = id.split('-').join('_');
    const parts: Array<string | null | undefined> = this.id.split('_');
    this.code = parts[0] as string;
    if (parts[1] !== undefined) {
      if (!/^[A-Z]+$/.test(parts[1] as string)) {
        this.variant = parts[1] as string;
        parts[1] = parts[2] ?? null;
      }
      if (parts[1]) this.region = parts[1];
    }
  }

  static all(): Record<string, Names> { return LANGS; }
  static regions(): Record<string, string> { return REGIONS; }
  getNames(): Names {
    this.names ??= LANGS[this.code] ?? { isoName: this.code, nativeName: this.code };
    return this.names;
  }
  getId(): string { return this.id; }
  getCode(): string { return this.code; }
  getVariant(): string | null { return this.variant; }
  getVariantName(): string | null {
    if (this.variant === 'Latn') return 'Latin';
    if (this.variant === 'Cyrl') return 'Cyrillic';
    return this.variant;
  }
  getRegion(): string | null { return this.region; }
  getRegionName(): string | null { return this.region ? (REGIONS[this.region] ?? this.region) : null; }
  getFullIsoName(): string { this.isoName ??= this.getNames().isoName; return this.isoName; }
  setIsoName(isoName: string): this { this.isoName = isoName; return this; }
  getFullNativeName(): string { this.nativeName ??= this.getNames().nativeName; return this.nativeName; }
  setNativeName(nativeName: string): this { this.nativeName = nativeName; return this; }
  getIsoName(): string { const n = this.getFullIsoName(); return (n.includes(',') ? n.slice(0, n.indexOf(',')) || n : n).trim(); }
  getNativeName(): string { const n = this.getFullNativeName(); return (n.includes(',') ? n.slice(0, n.indexOf(',')) || n : n).trim(); }
  #describe(name: string): string {
    const region = this.getRegionName();
    const variant = this.getVariantName();
    return name + (region ? ` (${region})` : '') + (variant ? ` (${variant})` : '');
  }
  getIsoDescription(): string { return this.#describe(this.getIsoName()); }
  getNativeDescription(): string { return this.#describe(this.getNativeName()); }
  getFullIsoDescription(): string { return this.#describe(this.getFullIsoName()); }
  getFullNativeDescription(): string { return this.#describe(this.getFullNativeName()); }
  toString(): string { return this.getId(); }
  jsonSerialize(): string { return this.getIsoDescription(); }
  toJSON(): string { return this.jsonSerialize(); }
}

pinClassName(Language, 'Language');
