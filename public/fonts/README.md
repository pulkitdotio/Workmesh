# Self-hosted fonts

## STIX Two Text — illustrated footer only

STIX Two Text by The STIX Fonts Project Authors / Tiro Typeworks, under the included [SIL OFL](STIXTwoText-OFL.txt). Retrieved 2026-11-13 from the [Google Fonts distribution](https://github.com/google/fonts/tree/main/ofl/stixtwotext), upstream [STIX Fonts](https://github.com/stipub/stixfonts).

The official Latin variable WOFF2 subset is **28,544 bytes**, weights 400–700. `next/font/local` scopes its variable to `.seascape-footer`, with `display: swap` and no font preload. No runtime font-service request occurs. Inter, Instrument Sans, their binaries, and their existing loaders are unchanged. The matching Times fallback is only a fallback; the shipping serif is STIX Two Text.

## Inter — approved hero

Inter Variable by The Inter Project Authors, self-hosted under the included [SIL Open Font License](OFL.txt).

Downloaded from the [official font distribution](https://rsms.me/inter/font-files/InterVariable.woff2) on 2026-11-08. The shipped WOFF2 is a Latin/punctuation/arrow subset (109,872 bytes) made with FontTools and Brotli, preserving all OpenType layout features and the weight/optical-size axes. No runtime font service or external request is required. The original full font was 352,240 bytes.

## Instrument Sans — below the hero only

Instrument Sans by The Instrument Sans Project Authors, under the included [SIL OFL](InstrumentSans-OFL.txt). Source: [Google Fonts distribution](https://github.com/google/fonts/tree/main/ofl/instrumentsans), linked to the [Instrument project](https://github.com/Instrument/instrument-sans), retrieved 2026-11-08.

`InstrumentSans[wdth,wght].ttf` was instantiated at normal width (`wdth=100`) and subset with FontTools/Brotli to Latin, punctuation and arrows, retaining OpenType layout features and variable weight support. Shipped `InstrumentSans-latin.woff2`: **38,708 bytes**. The loader uses weights 400–700, display swap and a metric-adjusted fallback. No runtime Google Fonts request occurs. The original hero's Inter file and loading configuration were not changed.
