"""Small line drawings for the example cards and pages, one per kind of project.

Rules (the same as the other drawings of the site): inline SVG, no words, colours from the page's variables so light and dark
both work, motion in CSS only (a slow loop on one or two parts), and no motion when the reader asked for reduced motion.
Each drawing is 200 x 80 with the ground at y = 68.
"""

GROUND = '<path class="g" d="M4 68H196"/>'


def _win(x, y, cols, rows, dx=9, dy=9, w=4, h=5, blink=()):
    out = []
    for r in range(rows):
        for c in range(cols):
            k = ' class="b b%d"' % (1 + (r * cols + c) % 3) if (r * cols + c) in blink else ''
            out.append('<rect%s x="%s" y="%s" width="%s" height="%s"/>' % (k, x + c * dx, y + r * dy, w, h))
    return '<g class="w">' + ''.join(out) + '</g>'


ART = {
 # a hospital block with a cross and a canopy
 'hospital': '<rect class="f" x="52" y="22" width="62" height="46"/><rect x="114" y="38" width="44" height="30"/>' + _win(60, 30, 5, 3, blink=(2, 7, 11)) + _win(121, 45, 4, 2, 8, 9, blink=(1,))
             + '<path class="a" d="M83 8v10M78 13h10"/><path d="M40 68V56h12"/><circle class="a mv-pulse" cx="83" cy="13" r="9"/>',
 # a school with a flag and a clock
 'school': '<path class="f" d="M40 68V40h120v28"/><path d="M84 40V26l16-10 16 10v14"/><circle class="a" cx="100" cy="29" r="4"/>' + _win(48, 47, 3, 2, 10, 10, blink=(0, 4)) + _win(124, 47, 3, 2, 10, 10, blink=(2,))
           + '<rect x="94" y="52" width="12" height="16"/><path d="M168 68V30"/><path class="a mv-flag" d="M168 30h14l-4 5 4 5h-14"/>',
 # an arch bridge with a vehicle crossing
 'bridge': '<path d="M10 40H190"/><path class="f" d="M30 68C50 30 150 30 170 68"/><path d="M60 47V40M80 39.5V40M100 38V40M120 39.5V40M140 47V40M70 43V40M130 43V40M90 39V40M110 39V40"/><path d="M30 68V40M170 68V40"/>'
           + '<g class="mv-cross"><rect class="a" x="0" y="33" width="14" height="6" rx="1.5"/></g><path class="wv" d="M40 74q6-4 12 0t12 0 12 0 12 0 12 0 12 0 12 0 12 0 12 0"/>',
 # a street: houses, a lamp post, a car, and the pipes under the roadway
 'road': '<path class="f" d="M22 52V38l12-8 12 8v14zM150 52V36l14-9 14 9v16z"/><path d="M30 52v-7h8v7M160 52v-8h8v8"/><path d="M4 52H196"/><path d="M96 52V22q0-5 8-5"/><path class="a" d="M102 17h6"/>'
         + '<g class="mv-cross"><path class="a" d="M0 50v-5h4l3-4h9l3 4h3v5z"/></g><path class="a ln" d="M10 62H190"/><path d="M10 70H190"/><path d="M60 58v8M140 58v8"/><rect x="56" y="54" width="8" height="4"/><rect x="136" y="54" width="8" height="4"/>',
 # a substation: gantry, transformer, lines
 'substation': '<path d="M30 68V24M54 68V24M24 24h36M30 34h24"/><path d="M36 24v6M48 24v6"/><rect class="f" x="84" y="44" width="34" height="24"/><path d="M90 44V34M101 44V34M112 44V34"/><path d="M124 50h6v12h-6"/>'
               + '<rect x="146" y="50" width="30" height="18"/><path d="M146 50l15-9 15 9"/><path class="a ln" d="M42 30C60 40 76 30 90 34"/><path class="a ln" d="M112 34c14-4 30 2 49 7"/>',
 # a high-speed train on a viaduct
 'rail': '<path d="M4 46H196"/><path d="M30 46v22M80 46v22M130 46v22M180 46v22"/><path class="f" d="M30 68q25-22 50 0M80 68q25-22 50 0M130 68q25-22 50 0"/>'
         + '<g class="mv-cross"><path class="a" d="M0 44V37q0-3 4-3h34q8 0 14 10z"/><path d="M8 38h6M18 38h6M28 38h6"/></g>',
 # a tall tower with a crane
 'tower': '<rect class="f" x="80" y="12" width="34" height="56"/>' + _win(86, 18, 3, 5, 9, 9, blink=(1, 6, 8, 13)) + '<rect x="114" y="40" width="26" height="28"/>' + _win(119, 46, 2, 2, 9, 9, blink=(3,))
          + '<path d="M150 68V10"/><g class="mv-crane"><path class="a" d="M134 12h44M150 10V4"/><path class="a" d="M172 12v10"/></g>',
 # a factory with a sawtooth roof and a stack
 'factory': '<path class="f" d="M36 68V44l20-12v12l20-12v12l20-12v12l20-12v36"/><rect x="116" y="50" width="40" height="18"/><path d="M140 50V20h8v30"/><path class="a mv-rise" d="M144 16q4-5 0-9t0-7"/>' + _win(44, 54, 6, 1, 11, 9, blink=(1, 4)),
 # an occupied office building with a new skin going up
 'office': '<rect class="f" x="66" y="14" width="56" height="54"/>' + _win(72, 20, 5, 5, 10, 9, blink=(3, 9, 12, 20)) + '<path class="a" d="M122 14v54M132 14v54M122 26h10M122 40h10M122 54h10"/><path class="a mv-rise2" d="M124 60h6"/>',
 # a logistics warehouse with a truck at the dock
 'warehouse': '<path class="f" d="M24 68V40l56-12 56 12v28"/><rect x="36" y="50" width="14" height="18"/><rect x="58" y="50" width="14" height="18"/><rect x="80" y="50" width="14" height="18"/><rect x="102" y="50" width="14" height="18"/>'
              + '<g class="mv-dock"><rect class="a" x="146" y="52" width="26" height="12"/><path class="a" d="M172 56h8l4 4v4h-12"/><circle cx="154" cy="66" r="2.5"/><circle cx="176" cy="66" r="2.5"/></g>',
 # a store with an awning
 'store': '<rect class="f" x="46" y="30" width="108" height="38"/><path class="a" d="M46 30h108l6 10H40z"/><rect x="60" y="46" width="30" height="16"/><rect x="110" y="46" width="30" height="16"/><rect x="94" y="48" width="12" height="20"/><rect class="a b b1" x="82" y="18" width="36" height="8"/>',
 # a metro station below ground with an elevator
 'metro': '<path d="M4 30H196"/><rect class="f" x="60" y="10" width="34" height="20"/><path d="M66 30V16h22v14"/><rect x="24" y="48" width="152" height="20"/><path d="M24 62h152"/><path d="M118 30v32M134 30v32"/>'
          + '<rect class="a mv-lift" x="120" y="34" width="12" height="12"/><g class="mv-cross2"><rect class="a" x="0" y="52" width="42" height="9" rx="2"/></g>',
 # a low housing block in wood frame
 'housing': '<path class="f" d="M36 68V30h128v38"/><path d="M30 30h140M36 30l-0 0"/>' + _win(44, 36, 12, 3, 10, 10, blink=(2, 9, 17, 23, 30)) + '<path class="a" d="M36 42h128M36 52h128"/>',
 # a laboratory with exhaust stacks
 'lab': '<rect class="f" x="40" y="28" width="96" height="40"/><path d="M52 28V14M64 28V14M76 28V14"/><path class="a mv-rise" d="M52 10q3-4 0-8M64 10q3-4 0-8M76 10q3-4 0-8"/>' + _win(48, 36, 8, 3, 11, 10, blink=(1, 10, 13, 20))
        + '<path class="a" d="M150 44v8l-8 14q-1 2 2 2h18q3 0 2-2l-8-14v-8M148 44h10"/>',
 # a stadium with a cable roof
 'stadium': '<path class="f" d="M28 68q0-20 72-20t72 20"/><path d="M28 68q0-34 72-34t72 34"/><path d="M150 68L176 8"/><path class="a ln" d="M176 8L60 40M176 8L88 36M176 8L116 35M176 8L142 38"/><ellipse class="a" cx="100" cy="42" rx="42" ry="6"/>',
 # a fire station with a hose tower
 'firehall': '<rect class="f" x="40" y="36" width="100" height="32"/><rect x="48" y="46" width="18" height="22"/><rect x="70" y="46" width="18" height="22"/><rect x="92" y="46" width="18" height="22"/><rect x="114" y="46" width="18" height="22"/>'
             + '<rect x="140" y="14" width="18" height="54"/><path d="M144 22h10M144 30h10"/><g class="mv-dock"><rect class="a" x="72" y="54" width="14" height="10"/><circle cx="76" cy="66" r="2"/><circle cx="83" cy="66" r="2"/></g>',
 # a water plant: round tanks and a pipe gallery
 'water': '<ellipse class="f" cx="56" cy="56" rx="30" ry="9"/><path d="M26 56v8q30 12 60 0v-8"/><g class="mv-spin" style="transform-origin:56px 56px"><path class="a" d="M30 56h52"/></g><rect class="f" x="112" y="36" width="56" height="32"/><path d="M112 36l28-10 28 10"/>'
          + '<path class="a ln" d="M86 60h26M168 56h24"/>' + _win(120, 46, 4, 1, 11, 9, blink=(1,)),
 # a data centre: long hall with cooling units and blinking racks
 'datacentre': '<rect class="f" x="30" y="34" width="120" height="34"/><path d="M40 34v-8h14v8M62 34v-8h14v8M84 34v-8h14v8M106 34v-8h14v8"/>' + _win(38, 42, 10, 2, 11, 10, w=6, h=4, blink=(0, 3, 5, 8, 11, 14, 16, 19))
               + '<rect x="156" y="48" width="20" height="20"/><path class="a ln" d="M150 56h6"/>',
 # an office tower turned into homes: old grid on one side, balconies on the other
 'conversion': '<rect class="f" x="72" y="10" width="56" height="58"/><path d="M100 10v58"/>' + _win(77, 16, 2, 6, 10, 9, blink=()) + '<g>' + ''.join('<path class="a" d="M104 %dh20M106 %dv-5M114 %dv-5M122 %dv-5"/>' % (y, y, y, y) for y in (22, 33, 44, 55, 66))
               + '</g><path class="a mv-rise2" d="M134 60h8"/>',
 # a stone heritage building with columns and scaffolding
 'heritage': '<path class="f" d="M44 68V34h84v34"/><path d="M40 34h92l-46-18z"/><path d="M54 68V40M66 68V40M78 68V40M94 68V40M106 68V40M118 68V40"/><path class="a" d="M138 68V22M152 68V22M138 30h14M138 44h14M138 58h14M138 30l14 14M152 44l-14 14"/><path class="a mv-rise2" d="M140 62h10"/>',
 # an airport pier with an aircraft at the gate
 'airport': '<path class="f" d="M20 68V44q40-14 96 0v24"/>' + _win(28, 52, 8, 1, 11, 9, w=7, h=6, blink=(2, 5)) + '<path d="M116 52h16v8"/><g class="mv-plane"><path class="a" d="M132 58h40q8 0 10 4h-50zM152 58l8-12h5l-3 12M170 58l5-8h3l-1 8"/></g>',
 # an arena and pool under one long roof
 'arena': '<path class="f" d="M28 68V46q72-34 144 0v22"/><path d="M28 46q72-20 144 0"/><rect x="92" y="52" width="16" height="16"/><path class="wv" d="M40 60q5-3 10 0t10 0 10 0 10 0"/><path class="a mv-skate" d="M124 60l8-6 8 6 8-6 8 6"/>',
 # a public pool and sports centre (the Montréal case study)
 'pool': '<path class="f" d="M30 68V40l70-18 70 18v28"/><path d="M30 40h140"/><rect x="44" y="50" width="112" height="14"/><path class="wv" d="M48 57q5-3 10 0t10 0 10 0 10 0 10 0 10 0 10 0 10 0 10 0 10 0"/><path class="a" d="M100 22v-8"/>',
}

CSS = """.ex-art{display:block;width:100%;height:auto;color:var(--ink)}
.ex-art *{fill:none;stroke:currentColor;stroke-width:1.5;stroke-linecap:round;stroke-linejoin:round;vector-effect:non-scaling-stroke}
.ex-art .g{stroke:var(--line);stroke-width:2}.ex-art .f{fill:var(--sunk)}.ex-art .a{stroke:var(--accent)}.ex-art rect.a,.ex-art path.a[d$="z"]{fill:var(--accent-soft)}
.ex-art .w rect{stroke-width:1;stroke:var(--muted)}.ex-art .w .b{fill:var(--accent);stroke:var(--accent)}.ex-art .wv{stroke:var(--accent);stroke-width:1;opacity:.7}.ex-art .ln{stroke-dasharray:3 4}
@media (prefers-reduced-motion:no-preference){
.ex-art .b1{animation:exb 7s infinite}.ex-art .b2{animation:exb 9s 2s infinite}.ex-art .b3{animation:exb 11s 4s infinite}
.ex-art .ln{animation:exl 6s linear infinite}.ex-art .wv{animation:exw 8s ease-in-out infinite alternate}
.ex-art .mv-cross{animation:exx 12s linear infinite}.ex-art .mv-cross2{animation:exx2 14s ease-in-out infinite}.ex-art .mv-pulse{animation:exp 6s ease-out infinite;transform-origin:83px 13px}
.ex-art .mv-flag{animation:exf 6s ease-in-out infinite;transform-origin:168px 35px}.ex-art .mv-crane{animation:exc 16s ease-in-out infinite alternate;transform-origin:150px 12px}
.ex-art .mv-rise{animation:exr 7s ease-in-out infinite}.ex-art .mv-rise2{animation:exr2 12s ease-in-out infinite}.ex-art .mv-lift{animation:exlift 10s ease-in-out infinite}
.ex-art .mv-dock{animation:exd 12s ease-in-out infinite}.ex-art .mv-spin{animation:exs 18s linear infinite}.ex-art .mv-plane{animation:expl 14s ease-in-out infinite}.ex-art .mv-skate{animation:exd 9s ease-in-out infinite}}
@keyframes exb{0%,60%,100%{opacity:1}70%,90%{opacity:.15}}@keyframes exl{to{stroke-dashoffset:-28}}@keyframes exw{to{transform:translateX(4px)}}
@keyframes exx{0%{transform:translateX(-10px);opacity:0}8%{opacity:1}92%{opacity:1}100%{transform:translateX(190px);opacity:0}}
@keyframes exx2{0%{transform:translateX(24px);opacity:0}15%{opacity:1}45%,60%{transform:translateX(70px);opacity:1}90%{opacity:1}100%{transform:translateX(134px);opacity:0}}
@keyframes exp{0%{transform:scale(.6);opacity:.9}70%,100%{transform:scale(1.5);opacity:0}}@keyframes exf{0%,100%{transform:skewY(0)}50%{transform:skewY(-6deg)}}
@keyframes exc{from{transform:rotate(-4deg)}to{transform:rotate(5deg)}}@keyframes exr{0%{transform:translateY(4px);opacity:0}40%{opacity:1}100%{transform:translateY(-6px);opacity:0}}
@keyframes exr2{0%{transform:translateY(0)}80%,100%{transform:translateY(-42px)}}@keyframes exlift{0%,15%{transform:translateY(0)}50%,65%{transform:translateY(14px)}100%{transform:translateY(0)}}
@keyframes exd{0%,100%{transform:translateX(0)}50%{transform:translateX(8px)}}@keyframes exs{to{transform:rotate(360deg)}}@keyframes expl{0%,20%{transform:translateX(0)}60%,100%{transform:translateX(34px)}}
"""


def svg(key):
    return '<svg class="ex-art" viewBox="0 0 200 80" aria-hidden="true" focusable="false">%s%s</svg>' % (GROUND, ART.get(key) or ART['office'])
