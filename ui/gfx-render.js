/* Graphics drawing, shared by the graphics page (what the switcher shows), the designer preview, the live view and
 * the template pictures in the app.
 *   GFX.mount(stage, { ghosts, onPick, base, out, still }) -> { update(state), select(id), layerEl(id), ... }
 * The stage is a 1920×1080 box; the caller scales it to fit. Text is always set with textContent / escaped.
 * Moving parts (spin, wave, 3D) are CSS animations, so they keep running smoothly between updates; pictures and
 * videos are kept between redraws so GIFs and videos don't restart. */
(function () {
  'use strict';
  const W = 1920,
    H = 1080;
  const BUNDLED = [
    ['Inter', 'Inter-Regular.otf', 400], ['Inter', 'Inter-Bold.otf', 700], ['Inter', 'Inter-Black.otf', 900],
    ['Montserrat', 'Montserrat.ttf', '100 900'], ['Roboto', 'Roboto.ttf', '100 900'], ['Open Sans', 'OpenSans.ttf', '300 800'],
    ['DM Sans', 'DMSans.ttf', '100 1000'], ['Source Sans 3', 'SourceSans3.ttf', '200 900'], ['Bitter', 'Bitter.ttf', '100 900'],
    ['Lora', 'Lora.ttf', '400 700'], ['Anton', 'Anton.ttf', 400], ['Archivo Black', 'ArchivoBlack.ttf', 400],
    ['Poppins', 'Poppins-Regular.ttf', 400], ['Poppins', 'Poppins-Bold.ttf', 700], ['Fira Sans', 'FiraSans-Regular.ttf', 400],
    ['Fira Sans', 'FiraSans-Bold.ttf', 700], ['Crimson Text', 'CrimsonText-Regular.ttf', 400], ['Crimson Text', 'CrimsonText-Bold.ttf', 700],
    ['Comic Relief', 'ComicRelief-Regular.ttf', 400], ['Comic Relief', 'ComicRelief-Bold.ttf', 700],
  ];
  // Simple icons (24×24, drawn here: no brand logos). Social names use plain symbols; upload a platform's own icon
  // as a picture if you want its exact logo.
  const ICONS = {
    headphones: 'M12 3a9 9 0 0 0-9 9v7a2 2 0 0 0 2 2h2v-8H5v-1a7 7 0 0 1 14 0v1h-2v8h2a2 2 0 0 0 2-2v-7a9 9 0 0 0-9-9z',
    wave: 'M3 10h2v4H3zm4-3h2v10H7zm4-4h2v18h-2zm4 4h2v10h-2zm4 3h2v4h-2z',
    follow: 'M10 12a4.5 4.5 0 1 0 0-9 4.5 4.5 0 0 0 0 9zm0 2c-4.4 0-8 2.2-8 5v2h16v-2c0-2.8-3.6-5-8-5zm9-6V5h-2v3h-3v2h3v3h2v-3h3V8z',
    share: 'M18 16a3 3 0 0 0-2.4 1.2l-6.7-3.4a3 3 0 0 0 0-1.6l6.7-3.4A3 3 0 1 0 15 7l-6.7 3.4a3 3 0 1 0 0 3.2L15 17a3 3 0 1 0 3-1z',
    sparkle: 'M12 2l2.2 6.8L21 11l-6.8 2.2L12 20l-2.2-6.8L3 11l6.8-2.2z',
    trophy: 'M6 2h12v3h3v3a5 5 0 0 1-5 5h-.3A5 5 0 0 1 13 15.9V19h4v3H7v-3h4v-3.1A5 5 0 0 1 8.3 13H8a5 5 0 0 1-5-5V5h3zm-1 5v1a3 3 0 0 0 1 2.2V7zm14 0v3.2A3 3 0 0 0 19 8V7z',
    coffee: 'M3 8h14v5a6 6 0 0 1-6 6H9a6 6 0 0 1-6-6zm14 1h2a3 3 0 0 1 0 6h-1.3a7 7 0 0 0 .3-2v-1h1a1 1 0 0 0 0-2h-2zM2 20h16v2H2z',
    star: 'M12 2l3 6.9 7.5.6-5.7 4.9 1.8 7.3L12 17.8 5.4 21.7l1.8-7.3L1.5 9.5 9 8.9z',
    heart: 'M12 21s-7.5-4.6-9.6-9.4C.9 8.2 3 4.5 6.6 4.5c2.2 0 3.6 1.2 5.4 3.2 1.8-2 3.2-3.2 5.4-3.2 3.6 0 5.7 3.7 4.2 7.1C19.5 16.4 12 21 12 21z',
    cross: 'M10 2h4v6h6v4h-6v10h-4V12H4V8h6z',
    mic: 'M12 2a3.5 3.5 0 0 1 3.5 3.5v6a3.5 3.5 0 0 1-7 0v-6A3.5 3.5 0 0 1 12 2zm-7 9h2a5 5 0 0 0 10 0h2a7 7 0 0 1-6 6.9V21h3v2H8v-2h3v-3.1A7 7 0 0 1 5 11z',
    play: 'M3 5.5A3.5 3.5 0 0 1 6.5 2h11A3.5 3.5 0 0 1 21 5.5v13a3.5 3.5 0 0 1-3.5 3.5h-11A3.5 3.5 0 0 1 3 18.5zM10 8v8l6-4z',
    video: 'M2 6.5A2.5 2.5 0 0 1 4.5 4h15A2.5 2.5 0 0 1 22 6.5v11a2.5 2.5 0 0 1-2.5 2.5h-15A2.5 2.5 0 0 1 2 17.5zM10 8.5v7l6-3.5z',
    photo: 'M4 6h3l2-2h6l2 2h3a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2zm8 3a4 4 0 1 0 0 8 4 4 0 0 0 0-8z',
    music: 'M9 3l12-2v14.5a3.5 3.5 0 1 1-2-3.2V5.4l-8 1.4v10.7A3.5 3.5 0 1 1 9 14.3z',
    chat: 'M4 3h16a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H9l-5 4v-4H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z',
    globe: 'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm6.9 9h-3a15 15 0 0 0-1.3-6 8 8 0 0 1 4.3 6zM12 4c.9 1.2 1.8 3.6 1.9 7h-3.8c.1-3.4 1-5.8 1.9-7zM9.4 5a15 15 0 0 0-1.3 6h-3a8 8 0 0 1 4.3-6zM5.1 13h3a15 15 0 0 0 1.3 6 8 8 0 0 1-4.3-6zM12 20c-.9-1.2-1.8-3.6-1.9-7h3.8c-.1 3.4-1 5.8-1.9 7zm2.6-1a15 15 0 0 0 1.3-6h3a8 8 0 0 1-4.3 6z',
    mail: 'M3 5h18a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1zm1 2.4V17h16V7.4l-8 5.3z',
    at: 'M12 2a10 10 0 0 0 0 20h5v-2h-5a8 8 0 1 1 8-8v1.5a1.5 1.5 0 0 1-3 0V12a5 5 0 1 0-1.5 3.6A3.5 3.5 0 0 0 22 13.5V12A10 10 0 0 0 12 2zm0 7a3 3 0 1 1 0 6 3 3 0 0 1 0-6z',
    bell: 'M12 2a6 6 0 0 1 6 6v5l2 3v1H4v-1l2-3V8a6 6 0 0 1 6-6zm-2.5 17h5a2.5 2.5 0 0 1-5 0z',
    check: 'M9 16.2L4.8 12l-1.4 1.4L9 19 21 7l-1.4-1.4z',
    arrow: 'M2 10h14l-5-5 1.4-1.4L20 11l-7.6 7.4L11 17l5-5H2z',
    pin: 'M12 2a7 7 0 0 1 7 7c0 5.2-7 13-7 13S5 14.2 5 9a7 7 0 0 1 7-7zm0 4.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5z',
    calendar: 'M7 2h2v2h6V2h2v2h3a1 1 0 0 1 1 1v15a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1h3zM5 9v10h14V9z',
    fire: 'M13.5 1s1 3.5-1.5 6.5S8 12 8 15a4 4 0 0 0 8 0c0-1.5-.6-2.6-1-3.5 2 .8 4 3 4 6A7 7 0 0 1 5 17c0-5 3.5-7.5 5.5-10S13.5 1 13.5 1z',
    live: 'M12 8a4 4 0 1 1 0 8 4 4 0 0 1 0-8zM4.9 4.9l1.4 1.4a8 8 0 0 0 0 11.4l-1.4 1.4a10 10 0 0 1 0-14.2zm14.2 0a10 10 0 0 1 0 14.2l-1.4-1.4a8 8 0 0 0 0-11.4z',
    gift: 'M3 8h18v4H3zm1 5h7v9H4zm9 0h7v9h-7zM12 8C10 4 6 3 6 5.5S9 8 12 8zm0 0c2-4 6-5 6-2.5S15 8 12 8z',
    phone: 'M6.6 2.5l3 3.3-1.8 2.6a14 14 0 0 0 7.8 7.8l2.6-1.8 3.3 3-1.6 3.3C12.3 21 3 11.7 3.3 4.1z',
    thumb: 'M2 10h4v11H2zm6 11V10l5-8 1.5 1c.5.4.7 1 .5 1.6L14 9h6.5a2 2 0 0 1 2 2.4l-1.6 8A2 2 0 0 1 19 21z',
    hands: 'M11 21H9l-5-5 2-9 2 1-1 6 4 3zm2 0h2l5-5-2-9-2 1 1 6-4 3z',
  };
  const css = `
${'' /* fonts that come with the app */}
.gfx-stage{position:relative;width:${W}px;height:${H}px;overflow:hidden;transform-origin:0 0}
.gx{position:absolute;box-sizing:border-box;opacity:0;--t:550ms;transition:opacity var(--t) ease,transform var(--t) cubic-bezier(.2,.8,.2,1),clip-path var(--t) ease,filter var(--t) ease,visibility 0s linear var(--t);visibility:hidden;pointer-events:none}
.gx.gx-on{opacity:1;transform:none;filter:none;visibility:visible;transition-delay:0s}
.gx-ghost .gx{visibility:visible}
.gx.gx-sleep,.gx.gx-sleep *{animation-play-state:paused!important}
.gx.a-off-left,.gx.a-off-right,.gx.a-off-down{opacity:1;transform:translate(var(--ox,0px),var(--oy,0px));transition:transform var(--t) cubic-bezier(.45,0,.25,1),visibility 0s linear var(--t)}
.gx.a-off-left.gx-on,.gx.a-off-right.gx-on,.gx.a-off-down.gx-on{transform:none;transition-delay:0s}
.gx.a-slide-left{transform:translateX(-80px)}.gx.a-slide-right{transform:translateX(80px)}.gx.a-slide-up{transform:translateY(60px)}.gx.a-slide-down{transform:translateY(-60px)}
.gx.a-pop{transform:scale(.6)}.gx.a-blur{filter:blur(18px)}
.gx.a-wipe{opacity:1;clip-path:inset(0 100% 0 0)}.gx.a-wipe.gx-on{clip-path:inset(0 0 0 0)}
.gx.a-type{opacity:1;clip-path:inset(0 100% 0 0);transition:opacity 1ms,clip-path var(--t) steps(28,end)}.gx.a-type.gx-on{clip-path:inset(0 -20% 0 0)}
.gx.a-none{transition:none}
.gx.a-build{transition:none;opacity:0;visibility:hidden}
.gx.a-build.gx-on,.gx.a-build.gx-leave{opacity:1;visibility:visible}
.gx-ghost .gx.a-build{visibility:visible}
.gx.gx-enter .gx-p,.gx.gx-leave .gx-p{animation-duration:var(--tin);animation-timing-function:var(--ease);animation-fill-mode:both;animation-delay:calc(var(--i,0) * var(--st))}
.gx.gx-enter .gx-p{animation-name:var(--an)}
.gx.gx-leave .gx-p{animation-name:var(--ao);animation-duration:var(--tout);animation-direction:reverse;animation-delay:calc((var(--n,0) - var(--i,0)) * var(--st) / 2)}
.gx.gx-enter .gx-p[data-sm],.gx.gx-leave .gx-p[data-sm]{animation-timing-function:cubic-bezier(.65,0,.25,1)}
.gx.gx-enter .gx-p[data-ty]{animation-timing-function:steps(22,end)}
.gx .gx-p[data-r=line]{transform-origin:0 50%}.gx .gx-p[data-r=line][data-v]{transform-origin:50% 100%}
@keyframes gxb-fade{from{opacity:0}}
@keyframes gxb-slide{from{opacity:0;transform:translateX(-70px)}}
@keyframes gxb-rise{from{opacity:0;transform:translateY(65%)}}
@keyframes gxb-drop{from{opacity:0;transform:translateY(-80px)}}
@keyframes gxb-pop{from{opacity:0;transform:scale(.25)}}
@keyframes gxb-grow{from{transform:scaleX(0)}}
@keyframes gxb-growy{from{transform:scaleY(0)}}
@keyframes gxb-open{from{transform:scale(0,.06)}45%{transform:scale(1,.06)}}
@keyframes gxb-blur{from{opacity:0;filter:blur(16px);transform:scale(1.08)}}
@keyframes gxb-flip{from{opacity:0;transform:perspective(900px) rotateX(-95deg)}}
@keyframes gxb-mask{from{-webkit-mask-image:linear-gradient(90deg,#000 50%,transparent 50%);mask-image:linear-gradient(90deg,#000 50%,transparent 50%);-webkit-mask-size:200% 100%;mask-size:200% 100%;-webkit-mask-position:100% 0;mask-position:100% 0}to{-webkit-mask-image:linear-gradient(90deg,#000 50%,transparent 50%);mask-image:linear-gradient(90deg,#000 50%,transparent 50%);-webkit-mask-size:200% 100%;mask-size:200% 100%;-webkit-mask-position:0 0;mask-position:0 0}}
.gx .gx-bars{display:inline-flex;align-items:center;gap:.09em;height:.82em;margin-right:.38em;vertical-align:-.1em}
.gx .gx-bars i{display:block;width:.12em;height:100%;border-radius:.1em;background:currentColor;animation:gxbar .9s ease-in-out infinite}
.gx .gx-bars i:nth-child(2){animation-duration:.7s;animation-delay:-.3s}.gx .gx-bars i:nth-child(3){animation-duration:1.1s;animation-delay:-.5s}.gx .gx-bars i:nth-child(4){animation-duration:.8s;animation-delay:-.15s}.gx .gx-bars i:nth-child(5){animation-duration:1s;animation-delay:-.6s}
@keyframes gxbar{0%,100%{transform:scaleY(.28)}50%{transform:scaleY(1)}}
.gx .gx-dot{display:inline-block;width:.42em;height:.42em;border-radius:50%;margin-right:.38em;vertical-align:.1em;position:relative}
.gx .gx-dot::after{content:'';position:absolute;inset:0;border-radius:50%;background:inherit;animation:gxdot 1.4s ease-out infinite}
@keyframes gxdot{from{transform:scale(1);opacity:.75}to{transform:scale(2.8);opacity:0}}
.gx .gx-chk{display:inline-block;width:.66em;height:.66em;margin-left:.3em;vertical-align:.02em}
.gx .gx-ringw{position:relative;display:flex;align-self:center;flex:none}
.gx .gx-ring{position:absolute;inset:-8px;border-radius:50%;-webkit-mask:radial-gradient(farthest-side,transparent calc(100% - 5px),#000 calc(100% - 4px));mask:radial-gradient(farthest-side,transparent calc(100% - 5px),#000 calc(100% - 4px));animation:gxring 3.2s linear infinite;pointer-events:none}
@keyframes gxring{to{transform:rotate(360deg)}}
.gx.gx-on.a-slide-left,.gx.gx-on.a-slide-right,.gx.gx-on.a-slide-up,.gx.gx-on.a-slide-down,.gx.gx-on.a-pop{transform:none}
.gx .gx-tf{position:relative;width:100%;height:100%}
.gx .gx-e,.gx .gx-ew{position:relative;width:100%;height:100%}
.gx .gx-c{position:relative;width:100%;height:100%}
.gx .gx-row{display:flex;width:100%;position:relative}
.gx .gx-box{display:flex;align-items:stretch;max-width:100%;box-sizing:border-box;overflow:hidden;position:relative;flex:none}
.gx .gx-bar{position:absolute;z-index:1}
.gx .gx-logo{flex:none;object-fit:contain;align-self:center;display:block}
.gx .gx-tile{flex:none;display:flex;align-items:center;justify-content:center;align-self:stretch}
.gx .gx-txt{display:flex;flex-direction:column;justify-content:center;min-width:0;position:relative;z-index:1}
.gx .gx-l1,.gx .gx-l2,.gx .gx-li{white-space:pre-wrap;overflow-wrap:anywhere;line-height:1.15}
.gx .gx-nowrap{white-space:pre;overflow:hidden}
.gx .gx-l1.gx-sc{align-self:stretch}
.gx .gx-vn{font-size:.65em;vertical-align:.3em;line-height:0;margin-right:.25em}
.gx .gx-ref{display:block;text-align:right;font-size:.65em;margin-top:.15em}
.gx .gx-scb .gx-ref{margin-right:1.2em}
.gx .gx-l2:empty,.gx .gx-l1:empty{display:none}
.gx .gx-tab{position:absolute;left:0;bottom:100%;font-weight:800;letter-spacing:.06em;padding:.18em .6em;z-index:2;white-space:nowrap}
.gx .gx-t2{box-sizing:border-box;display:flex;align-items:center;flex:none}
.gx .gx-under{height:4px;margin:.25em 0 .2em}
.gx .gx-media{position:absolute;inset:0;width:100%;height:100%;z-index:0;display:block}
.gx .gx-img{width:100%;height:100%;display:block}
.gx .gx-sh{position:absolute;inset:0;pointer-events:none;z-index:3;background:linear-gradient(105deg,transparent 38%,rgba(255,255,255,.55) 50%,transparent 62%);background-size:300% 100%;animation:gxshim var(--d,3s) linear infinite}
.gx.gx-full .gx-c{display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center}
.gx .gx-ftxt{position:relative;display:flex;flex-direction:column;gap:.3em;z-index:1}
.gx .gx-final{animation:gxfinal .5s ease-in-out infinite alternate}
.gx .gx-burst{animation:gxburst .9s ease-out both}
.gx .gx-swap{animation:gxswap .45s ease both}
.gx .gx-strip{position:absolute;left:0;top:0;height:100%;display:flex;align-items:center;white-space:pre;will-change:transform}
.gx .gx-tiles{display:flex;gap:.12em;align-items:center;justify-content:center}
.gx .gx-tile1{display:flex;align-items:center;justify-content:center;min-width:.72em;padding:.08em .1em;line-height:1}
.gx .gx-3d{position:absolute;inset:0;perspective:1400px;display:flex;align-items:center;justify-content:center}
.gx .gx-spin{position:relative;transform-style:preserve-3d;animation:gxspin var(--d,8s) linear infinite}
.gx:not(.gx-on) .gx-can .gx-spin{animation:none}
.gx .gx-can{transform-style:preserve-3d;transition:transform 1.2s cubic-bezier(.4,0,.2,1)}
.gx:not(.gx-on) .gx-can{transform:scaleX(var(--fs))}
.gx .gx-st{position:absolute;top:0;backface-visibility:hidden;transition:transform 1.2s cubic-bezier(.4,0,.2,1);transform:var(--cyl)}
.gx:not(.gx-on) .gx-st{transform:var(--flat)}
.gx .gx-canshade{position:absolute;inset:0;pointer-events:none;opacity:1;transition:opacity 1.2s}
.gx:not(.gx-on) .gx-canshade{opacity:0}
.gx .gx-face{position:absolute;inset:0;backface-visibility:hidden;background-size:cover;background-position:center}
.gx .gx-wave{position:absolute;inset:0}
.gx .gx-ws{position:absolute;top:0;height:100%;background-repeat:no-repeat;animation:gxwave var(--d,3s) ease-in-out infinite}
@keyframes gxspin{from{transform:rotateX(var(--tilt,0deg)) rotateY(0)}to{transform:rotateX(var(--tilt,0deg)) rotateY(-360deg)}}
@keyframes gxcoin{from{transform:rotateY(0)}to{transform:rotateY(360deg)}}
@keyframes gxcard{0%,38%{transform:rotateY(0)}50%,88%{transform:rotateY(180deg)}100%{transform:rotateY(360deg)}}
@keyframes gxtilt{0%,100%{transform:rotateX(calc(var(--tl)*.6)) rotateY(calc(var(--tl)*-1))}50%{transform:rotateX(calc(var(--tl)*-.6)) rotateY(var(--tl))}}
@keyframes gxglobe{from{background-position:0 0}to{background-position:var(--gw) 0}}
@keyframes gxwave{0%,100%{transform:translateY(calc(var(--a)*-1));filter:brightness(calc(1 + var(--sh)))}50%{transform:translateY(var(--a));filter:brightness(calc(1 - var(--sh)))}}
@keyframes gxshim{from{background-position:120% 0}to{background-position:-120% 0}}
@keyframes gxfx-spin{from{transform:rotate(0)}to{transform:rotate(360deg)}}
@keyframes gxfx-pulse{from{transform:scale(1)}to{transform:scale(var(--k))}}
@keyframes gxfx-breathe{from{transform:scale(1);opacity:1}to{transform:scale(var(--k));opacity:.88}}
@keyframes gxfx-bounce{0%,100%{transform:translateY(0);animation-timing-function:cubic-bezier(.3,0,.7,.4)}50%{transform:translateY(var(--m));animation-timing-function:cubic-bezier(.3,.6,.7,1)}}
@keyframes gxfx-float{0%,100%{transform:translate(0,0)}33%{transform:translate(calc(var(--m)*-.4),var(--m))}66%{transform:translate(calc(var(--m)*.4),calc(var(--m)*.5))}}
@keyframes gxfx-wiggle{0%,100%{transform:rotate(calc(var(--r)*-1))}50%{transform:rotate(var(--r))}}
@keyframes gxfx-glow{from{filter:drop-shadow(0 0 0 transparent)}to{filter:drop-shadow(0 0 var(--g) var(--gc))}}
@keyframes gxfx-path{from{transform:translateX(var(--from))}to{transform:translateX(var(--to))}}
@keyframes gxfinal{from{transform:scale(1)}to{transform:scale(1.07)}}
@keyframes gxburst{0%{transform:scale(1);filter:brightness(1)}35%{transform:scale(1.25);filter:brightness(1.8) drop-shadow(0 0 30px rgba(255,255,255,.9))}100%{transform:scale(1);filter:brightness(1)}}
@keyframes gxswap{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:none}}
.gx-ghost .gx:not(.gx-on){opacity:.38;transform:none;clip-path:none;filter:none}
.gx-ghost.gx-only .gx:not(.gx-on):not(.gx-sel):not(.gx-msel){opacity:0;pointer-events:none}
.gx-ghost .gx{pointer-events:auto;cursor:move}
.gx-ghost .gx.gx-lock{cursor:default}
.gx-ghost .gx.gx-sel{outline:3px solid #378add;outline-offset:2px}
.gx-ghost .gx.gx-msel{outline:3px dashed #1d9e75;outline-offset:2px}
.gx-ghost .gx:not(.gx-on).gx-sel{outline-style:dashed}
.gx-ghost .gx.k-image.gx-empty{outline:2px dashed #888}`;
  function addCss(base) {
    if (document.getElementById('gfx-css')) return;
    const st = document.createElement('style');
    st.id = 'gfx-css';
    st.textContent = BUNDLED.map(([fam, file, w]) => `@font-face{font-family:"${fam}";src:url("${base}/fonts/${file}");font-weight:${w};font-display:block}`).join('\n') + css;
    document.head.appendChild(st);
  }
  const rgba = (hex, a) => {
    const n = parseInt(String(hex || '#000000').slice(1), 16);
    return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
  };
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const two = (n) => String(n).padStart(2, '0');
  function fmtLeft(ms) {
    const t = Math.max(0, Math.ceil(ms / 1000)),
      h = Math.floor(t / 3600),
      m = Math.floor((t % 3600) / 60),
      s = t % 60;
    return h ? h + ':' + two(m) + ':' + two(s) : m + ':' + two(s);
  }
  function fmtUp(ms) {
    const t = Math.max(0, Math.floor(ms / 1000)),
      h = Math.floor(t / 3600),
      m = Math.floor((t % 3600) / 60),
      s = t % 60;
    return h ? h + ':' + two(m) + ':' + two(s) : m + ':' + two(s);
  }
  const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const BRUSH = (() => {
    let seed = 7;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const top = [], bot = [];
    for (let x = 10; x <= 990; x += 14) {
      top.push(`${x},${(14 + rnd() * 16 + (x < 60 ? (60 - x) * 0.5 : 0)).toFixed(1)}`);
      bot.push(`${1000 - x},${(186 - rnd() * 16 - (x < 50 ? (50 - x) * 0.6 : 0)).toFixed(1)}`);
    }
    return `M0,40 L${top.join(' L')} L1000,26 L994,70 L1000,120 L990,180 L${bot.join(' L')} L0,170 L8,120 L2,80 Z`;
  })();
  /**
   * A Bible slide: one line that is only a reference ("Luke 2:40", "1 John 3:16-18 (NKJV)") plus the verse.
   * Gives { ref, body: [text or { n: verse number }] }, or null when the slide is not scripture (songs stay as they are).
   */
  const REF = /^(?!.*(?:day|Service|Doors|Time|Starts?|[AaPp]\.?[Mm]\.?) ?\d|.*\d ?[AaPp]\.?[Mm]\b)((?:[1-3]|I{1,3})\s?)?[A-Z][A-Za-z.]*(?: (?:of )?[A-Z][A-Za-z.]*)* (\d{1,3}):(\d{1,3})(?:\s?[-–—,]\s?(?:\d{1,3}:)?\d{1,3})*(?:\s*[([]?[A-Z][A-Za-z]{1,6}\d{0,4}[)\]]?)?$/;
  function scripture(text) {
    const lines = String(text || '').split('\n');
    if (lines.length < 2) return null;
    const at = REF.test(lines[lines.length - 1]) ? lines.length - 1 : REF.test(lines[0]) ? 0 : -1;
    if (at < 0) return null;
    const ref = lines[at];
    const m = /:(\d{1,3})(?:\s?[-–—]\s?(\d{1,3})(?!:|\d))?/.exec(ref);
    const from = +m[1];
    const to = Math.max(from, +(m[2] || 0));
    const txt = lines.filter((_, i) => i !== at).join('\n');
    const body = [];
    let last = 0;
    // a verse number is stuck to its first word (40And), or stands before it at the start of the verse (40 And)
    txt.replace(/(^|\s)(\d{1,3})(\s?)(?=["'“‘([]*[A-Za-z])/g, (all, pre, n, gap, i) => {
      const before = txt.slice(0, i).trim();
      const inRange = +n >= from && +n <= to;
      if (gap ? !(inRange && (!before || /[.!?;:,"'”’)]$/.test(before))) : /^(?:st|nd|rd|th)\b/.test(txt.slice(i + all.length))) return all;
      body.push(txt.slice(last, i) + pre, { n });
      last = i + all.length;
      return all;
    });
    body.push(txt.slice(last));
    return { ref, body };
  }
  const scriptureHtml = (sc, join) =>
    sc.body.map((x) => (x.n ? `<span class="gx-vn">${x.n}</span>` : esc(join ? x.replace(/\n+/g, ' ') : x))).join('') + `<span class="gx-ref">${esc(sc.ref)}</span>`;
  // the box's gradient inside the paint stroke, turned the same way as a CSS gradient (90 = left to right)
  const brushGrad = (a, b, angle) => {
    const t = ((angle || 90) * Math.PI) / 180;
    const len = (Math.abs(Math.sin(t)) + Math.abs(Math.cos(t))) / 2;
    const dx = Math.sin(t) * len;
    const dy = -Math.cos(t) * len;
    const n = (v) => v.toFixed(4);
    return `<linearGradient id="g" x1="${n(0.5 - dx)}" y1="${n(0.5 - dy)}" x2="${n(0.5 + dx)}" y2="${n(0.5 + dy)}"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient>`;
  };
  const brushBg = (col, col2, angle) => `url('data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 200" preserveAspectRatio="none">${col2 ? brushGrad(col, col2, angle) : ""}<path fill="${col2 ? "url(#g)" : col}" d="${BRUSH}"/></svg>`).replace(/'/g, '%27')}') center/100% 100% no-repeat`;
  const iconSvg = (name, fill) => `<svg viewBox="0 0 24 24" width="100%" height="100%" aria-hidden="true"><path fill="${fill}" d="${ICONS[name] || ICONS.star}"/></svg>`;
  // weather: Open-Meteo weather code -> a simple drawn picture
  function weatherSvg(code, c) {
    const sun = `<circle cx="12" cy="12" r="4.5" fill="#f5b942"/><g stroke="#f5b942" stroke-width="1.6" stroke-linecap="round">${[0, 45, 90, 135, 180, 225, 270, 315].map((a) => `<line x1="12" y1="2.5" x2="12" y2="5" transform="rotate(${a} 12 12)"/>`).join('')}</g>`;
    const cloud = `<path fill="${c}" d="M7 19a4.5 4.5 0 0 1-.6-9 6 6 0 0 1 11.4 1.6A3.8 3.8 0 0 1 17.5 19z"/>`;
    let inner;
    if (code === 0) inner = sun;
    else if (code <= 2) inner = `<g transform="translate(-3 -3) scale(.8)">${sun}</g>` + cloud;
    else if (code <= 48) inner = cloud;
    else if (code <= 67 || (code >= 80 && code <= 82)) inner = cloud + `<g stroke="#5fb0ff" stroke-width="1.6" stroke-linecap="round"><line x1="9" y1="20" x2="8" y2="23"/><line x1="13" y1="20" x2="12" y2="23"/><line x1="17" y1="20" x2="16" y2="23"/></g>`;
    else if (code <= 86) inner = cloud + `<g fill="#fff"><circle cx="9" cy="21.5" r="1"/><circle cx="13" cy="22.5" r="1"/><circle cx="17" cy="21.5" r="1"/></g>`;
    else inner = cloud + `<path fill="#f5b942" d="M12 18l-2 4h2l-1 3 4-5h-2l1-2z"/>`;
    return `<svg viewBox="0 0 24 26" width="100%" height="100%" aria-hidden="true">${inner}</svg>`;
  }

  function mount(stage, opts = {}) {
    const base = opts.base || '';
    addCss(base);
    stage.classList.add('gfx-stage');
    if (opts.ghosts) stage.classList.add('gx-ghost');
    let state = null,
      offset = 0,
      sel = null,
      msel = new Set();
    const els = new Map();
    const fontStyle = document.createElement('style');
    document.head.appendChild(fontStyle);
    const svgDefs = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svgDefs.setAttribute('width', '0');
    svgDefs.setAttribute('height', '0');
    svgDefs.style.position = 'absolute';
    stage.appendChild(svgDefs);
    let fontsKey = '';
    let vers = new Map();
    const fileUrl = (id) => base + '/api/gfx-file/' + encodeURIComponent(id) + (vers.get(id) ? '?v=' + encodeURIComponent(vers.get(id)) : '');
    const report = (msg) => opts.onError && opts.onError(msg);
    const serverNow = () => Date.now() + offset;
    const media = new Map(); // `${layer}|${key}` -> element (pictures and videos kept between redraws)

    function fontOf(L) {
      const f = String(L.style.font || '');
      return f.startsWith('gfx-') ? `"${f}", sans-serif` : f;
    }
    function playFail(m, id, e) {
      const n = e && e.name;
      if (n === 'NotAllowedError') report('this browser won’t start the video “' + id + '” by itself (it blocks videos from playing on their own).');
      else if (n === 'NotSupportedError') report('could not play the video “' + id + '” here: this browser can’t play that kind of video file. Save it as an MP4 (H.264), 1080p or smaller.');
    }
    function mediaEl(L, key, id, kind, fit) {
      const k = L.id + '|' + key;
      let m = media.get(k);
      const isVid = kind === 'video' || /\.(mp4|webm|mov)$/.test(id);
      const src = fileUrl(id);
      if (!m || m.dataset.src !== src || m.tagName !== (isVid ? 'VIDEO' : 'IMG')) {
        if (isVid) {
          m = document.createElement('video');
          m.muted = true;
          m.loop = true;
          m.autoplay = true;
          m.playsInline = true;
          m.setAttribute('muted', '');
          m.src = src;
          m.addEventListener('error', () => report('could not play the video “' + id + '” here: this browser can’t play that kind of video file. Save it as an MP4 (H.264), 1080p or smaller.'));
          const p = m.play && m.play();
          if (p && p.catch) p.catch((e) => playFail(m, id, e));
          // still nothing to show after 12 seconds while it should be playing: too big, or too slow to load
          setTimeout(() => {
            if (m.isConnected && m.readyState < 2 && !m.error) report('the video “' + id + '” still hasn’t started after 12 seconds. It may be too big for this browser; try a smaller MP4 (H.264, 1080p or 720p).');
          }, 12000);
          m.dataset.vid = id;
        } else {
          m = document.createElement('img');
          m.alt = '';
          m.draggable = false;
          m.decoding = 'async';
          m.addEventListener('error', () => report('could not show the picture “' + id + '” here'));
          m.src = src;
        }
        m.dataset.src = src;
        media.set(k, m);
      }
      m.style.objectFit = fit || 'cover';
      return m;
    }
    function build(L) {
      const el = document.createElement('div');
      el.className = 'gx';
      el.dataset.id = L.id;
      el.innerHTML = '<div class="gx-tf"><div class="gx-ew"></div></div>';
      if (opts.onPick) el.addEventListener('pointerdown', (e) => opts.onPick(L.id, e));
      stage.appendChild(el);
      return el;
    }
    const radii = (S) => (S.r || [0, 0, 0, 0]).map((v) => v + 'px').join(' ');
    function boxBg(S) {
      const a = S.bgAlpha;
      if (S.bg2) return `linear-gradient(${S.gradAngle || 90}deg,${rgba(S.bg, a)},${rgba(S.bg2, a)})`;
      return rgba(S.bg, a);
    }
    function textCss(L, big, second) {
      const S = L.style;
      const size = second ? S.size2 : S.size;
      const col = second ? S.color2 : S.color;
      const parts = [`font-family:${fontOf(L)}`, `font-size:${size}px`, `color:${col}`, `font-weight:${second ? 400 : S.bold ? 800 : 500}`, `line-height:${second ? 1.25 : 1.12}`];
      if (S.italic) parts.push('font-style:italic');
      if (S.upper) parts.push('text-transform:uppercase');
      if (S.spacing) parts.push(`letter-spacing:${S.spacing / 100}em`);
      const sh = [];
      if (S.shadow) sh.push(`0 ${Math.round(size * 0.06)}px ${Math.round(size * 0.22)}px rgba(0,0,0,.7)`);
      if (S.textFx === 'glow') sh.push(`0 0 ${S.fxSize * 2}px ${S.fxColor}`, `0 0 ${S.fxSize * 5}px ${S.fxColor}`);
      if (sh.length) parts.push('text-shadow:' + sh.join(','));
      if (S.textFx === 'outline') parts.push(`-webkit-text-stroke:${S.fxSize}px ${S.fxColor};paint-order:stroke fill`);
      void big;
      return parts.join(';');
    }
    function boxCss(S) {
      const parts = [S.brush ? `background:${brushBg(rgba(S.bg, S.bgAlpha), S.bg2 && rgba(S.bg2, S.bgAlpha), S.gradAngle)}` : `background:${boxBg(S)}`, `border-radius:${S.brush ? '0' : radii(S)}`];
      if (S.border) parts.push(`border:${S.border}px solid ${S.borderColor}`);
      // paint-stroke box: a shadow of the brushed shape (box-shadow would draw the plain rectangle's)
      if (S.boxShadow) parts.push(S.brush ? 'filter:drop-shadow(0 10px 15px rgba(0,0,0,.45))' : 'box-shadow:0 10px 30px rgba(0,0,0,.45)');
      if (S.slant) {
        const s = S.slant;
        const poly =
          S.slantSide === 'left' ? `polygon(${s}px 0,100% 0,100% 100%,0 100%)`
          : S.slantSide === 'both' ? `polygon(${s}px 0,100% 0,calc(100% - ${s}px) 100%,0 100%)`
          : `polygon(0 0,100% 0,calc(100% - ${s}px) 100%,0 100%)`;
        parts.push('clip-path:' + poly);
      }
      return parts.join(';');
    }
    // the list item a graphic shows right now (names list, lyrics, social handles, sponsors)
    function itemIdx(L) {
      const n = L.items.length;
      if (!n) return -1;
      if (L.listMode === 'cycle') return Math.floor(serverNow() / 1000 / Math.max(1, L.cycleSec)) % n;
      return Math.min(n - 1, L.idx || 0);
    }

    /* ---------- text graphics: lower third, text, clock, countdown (plain) ---------- */
    function textBoxHtml(L, line1, line2, o = {}) {
      const S = L.style;
      const pad = S.pad;
      const acc = S.accentW && S.accentSide !== 'under' ? S.accentW : 0;
      const pads = { left: 0, right: 0, top: 0, bottom: 0 };
      if (acc) pads[S.accentSide] = acc;
      const tPad = `${Math.round(pad * 0.7) + pads.top}px ${Math.round(pad * 1.2) + pads.right}px ${Math.round(pad * 0.7) + pads.bottom}px ${Math.round(pad * 1.2) + pads.left}px`;
      const al = S.align;
      const flexAl = al === 'center' ? 'center' : al === 'right' ? 'flex-end' : 'flex-start';
      const it = o.item;
      const logoId = (it && it.img) || (L.kind === 'lower' || L.kind === 'text' ? L.image : '');
      const icon = it && it.icon;
      let logo = '';
      const lsz = S.logoSize || Math.round(S.size * 1.9);
      if (icon) {
        logo = `<div class="gx-tile" style="width:${lsz}px;background:${S.logoTile ? S.accent : 'transparent'};border-radius:${S.logoRound ? '50%' : radii(S)};margin-left:${S.logoTile ? 0 : Math.round(pad * 0.8)}px"><div style="width:${Math.round(lsz * 0.6)}px;height:${Math.round(lsz * 0.6)}px">${iconSvg(icon, S.logoTile ? S.color : S.accent)}</div></div>`;
      } else if (logoId) {
        logo = S.logoTile
          ? `<div class="gx-tile" style="width:${lsz}px;background:${S.accent}"><i data-m="logo" style="width:${Math.round(lsz * 0.72)}px;height:${Math.round(lsz * 0.72)}px"></i></div>`
          : `<i data-m="logo" class="gx-logo" style="height:${lsz}px;width:${lsz}px;margin-left:${Math.round(pad * 0.8)}px;${S.logoRound ? 'border-radius:50%;object-fit:cover;' : ''}"></i>`;
      }
      const D = L.deco || {};
      if (logo && D.ring && S.logoRound) logo = `<span class="gx-ringw gx-p" data-r="logo" style="margin:${Math.round(pad * 0.5)}px ${Math.round(pad * 0.3)}px ${Math.round(pad * 0.5)}px ${Math.round(pad * 0.9)}px">${logo.replace(/margin-left:\d+px;?/, 'margin-left:0;')}<span class="gx-ring" style="background:conic-gradient(${S.accent},transparent 30%,${S.accent} 50%,transparent 80%,${S.accent})"></span></span>`;
      else if (logo) logo = logo.replace(/^<(div|i) class="/, '<$1 data-r="logo" class="gx-p ').replace(/^<i data-m="logo" class="/, '<i data-m="logo" data-r="logo" class="gx-p ');
      const bars = `<span class="gx-bars gx-p" data-r="deco" style="color:${S.accent}"><i></i><i></i><i></i><i></i><i></i></span>`;
      const dot = D.dot ? `<span class="gx-dot gx-p" data-r="deco" style="background:${S.accent}"></span>` : '';
      const check = D.check ? `<span class="gx-chk gx-p" data-r="deco"><svg viewBox="0 0 24 24" width="100%" height="100%" aria-hidden="true"><circle cx="12" cy="12" r="11" fill="${S.accent}"/><path d="M6.5 12.5l3.6 3.6 7.4-7.6" fill="none" stroke="#fff" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg></span>` : '';
      const barsOn1 = D.bars && !S.tab && !line2;
      const barsOn2 = D.bars && !S.tab && !!line2;
      const nowrap = S.fitText && L.kind !== 'text' ? ' gx-nowrap' : '';
      const under = S.accentSide === 'under' && S.accentW ? `<div class="gx-under gx-p" data-r="line" style="background:${S.accent};width:${Math.max(40, S.accentW * 8)}px;height:${Math.max(2, Math.round(S.accentW / 2.5))}px"></div>` : '';
      const l1 = `<div class="gx-l1${nowrap}${o.html1 ? (S.brush ? ' gx-sc gx-scb' : ' gx-sc') : ''} gx-p" data-r="text" style="${textCss(L, true)}">${dot}${barsOn1 ? bars : ''}${o.html1 || esc(line1)}${check}</div>`;
      const l2txt = `<div class="gx-l2${nowrap} gx-p" data-r="text2" style="${textCss(L, false, true)};margin-top:${o.labelFirst ? 0 : Math.round(S.size2 * 0.12)}px;margin-bottom:${o.labelFirst ? Math.round(S.size2 * 0.1) : 0}px">${barsOn2 ? bars : ''}${esc(line2)}</div>`;
      const tier = S.tier2 !== 'none' && line2;
      const inner = o.labelFirst ? l2txt + l1 + under : l1 + under + (tier ? '' : l2txt);
      let bar = '';
      if (acc) {
        const side = S.accentSide;
        const pos = side === 'left' ? `left:0;top:0;bottom:0;width:${acc}px` : side === 'right' ? `right:0;top:0;bottom:0;width:${acc}px` : side === 'top' ? `left:0;right:0;top:0;height:${acc}px` : `left:0;right:0;bottom:0;height:${acc}px`;
        bar = `<div class="gx-bar gx-p" data-r="line"${side === 'left' || side === 'right' ? ' data-v="1"' : ''} style="${pos};background:${S.accent}"></div>`;
      }
      const fixed = S.fixed;
      const vAl = S.valign === 'top' ? 'flex-start' : S.valign === 'bottom' ? 'flex-end' : 'center';
      const tab = S.tab ? `<div class="gx-tab gx-p" data-r="tab" style="background:${S.tabPlain ? 'transparent' : S.tabBg};color:${S.tabColor};font-family:${fontOf(L)};font-size:${Math.round(S.size2 * 0.8)}px;${S.tabPlain ? 'padding-left:0;margin-bottom:.25em;' : ''}">${D.bars ? bars.replace(`color:${S.accent}`, `color:${S.tabPlain ? S.accent : S.tabColor}`) : ''}${esc(S.tab)}</div>` : '';
      const video = L.video ? `<i data-m="video" class="gx-media"></i>` : '';
      const bgPic = L.bgImage && L.bgPlace === 'behind' ? `background-image:url('${fileUrl(L.bgImage)}');background-size:${L.bgFit === 'fill' ? '100% 100%' : L.bgFit};background-position:center;background-repeat:no-repeat;` : '';
      // paint-stroke box: the picture behind the words gets the same brushed edges
      const picMask = bgPic && S.brush ? `-webkit-mask:${brushBg('#000')};mask:${brushBg('#000')};` : '';
      const fill = S.fill || fixed;
      const box = `<div class="gx-box gx-p" data-r="box" style="${boxCss(S)};${fill ? 'flex:1 1 auto;width:100%;' : ''}${fixed ? 'height:100%;' : ''}">${video}${bgPic ? `<div class="gx-media" style="${bgPic}${picMask}"></div>` : ''}${bar}${logo}<div class="gx-txt" style="padding:${tPad};text-align:${al};align-items:${flexAl};${fill ? 'flex:1 1 auto;' : ''}${fixed ? 'justify-content:' + vAl + ';' : ''}">${inner}</div>${L.shimmer ? '<div class="gx-sh"></div>' : ''}</div>`;
      const t2 = tier
        ? `<div class="gx-t2 gx-p" data-r="box2" style="background:${S.brush ? brushBg(S.tier2Bg) : S.tier2Bg};padding:${Math.round(pad * 0.35)}px ${Math.round(pad * 1.2)}px;${S.tier2 === 'below' ? `margin-left:${S.accentSide === 'left' ? 0 : Math.round(pad * 0.6)}px;` : ''}${S.tier2 === 'beside' && S.slant ? `clip-path:polygon(${S.slant}px 0,100% 0,100% 100%,0 100%);margin-left:-${Math.round(S.slant * 0.6)}px;padding-left:${S.slant + 10}px;` : ''}"><div class="gx-l2${nowrap}" style="${textCss(L, false, true)}">${barsOn2 ? bars : ''}${esc(line2)}</div></div>`
        : '';
      const side = L.bgImage && (L.bgPlace === 'left' || L.bgPlace === 'right') ? `<i data-m="side" style="flex:none;align-self:flex-end;height:${L.bgSize}px;width:auto"></i>` : '';
      const free = L.bgImage && L.bgPlace === 'free' ? `<i data-m="free" class="gx-side" style="position:absolute;left:${L.bgX}px;top:${L.bgY}px;height:${L.bgSize}px;width:auto;z-index:${L.bgFront === false ? 0 : 4}"></i>` : '';
      const just = al === 'center' ? 'center' : al === 'right' ? 'flex-end' : 'flex-start';
      const rowStyle = `justify-content:${just};${side ? 'align-items:flex-end;' : ''}${fixed ? 'height:100%;' : ''}z-index:1`;
      let html;
      if (S.tier2 === 'below' && tier) html = `${tab}<div style="display:flex;flex-direction:column;align-items:${just};${fixed ? 'height:100%;' : ''}">${`<div class="gx-row" style="${rowStyle}">${L.bgPlace === 'left' ? side : ''}${box}${L.bgPlace === 'right' ? side : ''}</div>`}${t2}</div>`;
      else html = `<div class="gx-row" style="${rowStyle}">${L.bgPlace === 'left' ? side : ''}<div style="position:relative;display:flex;${fill ? 'flex:1 1 auto;' : ''}">${tab}${box}</div>${t2}${L.bgPlace === 'right' ? side : ''}</div>`;
      return html + free;
    }
    function textBoxMedia(L, item) {
      const S = L.style;
      const m = {};
      const logoId = (item && item.img) || (L.kind === 'lower' || L.kind === 'text' ? L.image : '');
      if (logoId) m.logo = [logoId, 'image', S.logoRound ? 'cover' : 'contain'];
      if (L.video) m.video = [L.video, 'video', L.videoFit];
      if (L.bgImage && (L.bgPlace === 'left' || L.bgPlace === 'right')) m.side = [L.bgImage, 'image', 'contain'];
      if (L.bgImage && L.bgPlace === 'free') m.free = [L.bgImage, 'image', 'contain'];
      return m;
    }

    /* ---------- the pieces each kind draws: returns { html, media, cls } ---------- */
    function clockText(L) {
      const d = new Date(serverNow() + (state ? state.tz : 0) * 60000);
      let h = d.getUTCHours();
      const m = d.getUTCMinutes(),
        s = d.getUTCSeconds();
      let t;
      if (L.clock.h24) t = two(h) + ':' + two(m) + (L.clock.seconds ? ':' + two(s) : '');
      else {
        const pm = h >= 12;
        h = h % 12 || 12;
        t = h + ':' + two(m) + (L.clock.seconds ? ':' + two(s) : '') + (pm ? ' PM' : ' AM');
      }
      return [t, L.clock.date ? DAYS[d.getUTCDay()] + ', ' + MONTHS[d.getUTCMonth()] + ' ' + d.getUTCDate() : '', d];
    }
    function cdLeft(L) {
      const c = L.cd;
      if (c.mode === 'up') return c.running ? serverNow() - c.startAt : c.left;
      return c.running ? Math.max(0, c.endAt - serverNow()) : c.left;
    }
    function cdStr(L) {
      const c = L.cd,
        left = cdLeft(L);
      if (c.mode !== 'up' && left <= 0 && c.zeroText) return c.zeroText;
      return c.mode === 'up' ? fmtUp(left) : fmtLeft(left);
    }
    const isLyr = (L) => !!(L.lyrics && L.lyrics.on);
    const ppText = () => (state && state.pp && state.pp.text) || '';
    let ppLast = '';
    // a slide with more words than fit gets smaller letters, so it never runs out of its frame
    function fitLyrics(L, el, c) {
      const box = c.querySelector('.gx-txt');
      const t = c.querySelector('.gx-l1');
      if (!box || !t || !t.clientWidth) return;
      if (document.fonts && document.fonts.status === 'loading' && !el._fontWait) {
        el._fontWait = true;
        document.fonts.ready.then(() => {
          el._fontWait = false;
          c.dataset.fit = '';
          if (el._L) paint(el._L, el);
        });
      }
      const key = [c.dataset.h, L.w, L.h, L.style.brush].join('|');
      if (c.dataset.fit === key) return;
      c.dataset.fit = key;
      const cs = getComputedStyle(box);
      const room = L.h - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom) - 2 * (L.style.border || 0) - (L.style.brush ? L.h * 0.16 : 0); // keep clear of the rough paint edges
      let fs = L.style.size;
      t.style.fontSize = fs + 'px';
      while (fs > 14 && t.offsetHeight > room) {
        fs = Math.max(14, fs * 0.95);
        t.style.fontSize = fs.toFixed(1) + 'px';
      }
    }
    function piece(L) {
      const S = L.style;
      switch (L.kind) {
        case 'lower':
        case 'text': {
          if (isLyr(L)) {
            // the live ProPresenter slide; while it fades out after a blank slide the last words stay in it
            const words = ppText() || ppLast || 'Your lyrics show here';
            const join = L.lyrics.lines === 'join';
            const bible = scripture(words);
            const sc = L.lyrics.verse === false ? null : bible;
            const caps = L.style.upper || (!!L.lyrics.caps && !bible); // songs in capitals, Bible verses as written
            const shown = join ? words.replace(/\n+/g, ' ') : words;
            const html1 = sc ? scriptureHtml(sc, join) : '';
            return { html: textBoxHtml({ ...L, items: [], style: { ...L.style, tier2: 'none', upper: caps } }, shown, '', { html1 }), media: textBoxMedia(L, null), swap: 'ly' + shown, lyrics: true };
          }
          const i = itemIdx(L);
          const it = i >= 0 ? L.items[i] : null;
          if (L.kind === 'text' && L.items.length && L.listMode === 'build') {
            // sermon points: the ones revealed so far
            const shown = L.items.slice(0, (L.idx || 0) + 1);
            const lines = shown.map((x, k) => `<div class="gx-li${k === shown.length - 1 ? ' gx-swap' : ''}" style="${textCss(L, true)};font-size:${S.size2}px;font-weight:${S.bold ? 700 : 500};margin-top:${Math.round(S.size2 * 0.35)}px">${esc(x.a)}</div>`).join('');
            const head = L.text.line1 ? `<div class="gx-l1" style="${textCss(L, true)}">${esc(L.text.line1)}</div>` : '';
            return { html: `<div class="gx-row"><div class="gx-box" style="${boxCss(S)}"><div class="gx-txt" style="padding:${Math.round(S.pad * 0.8)}px ${Math.round(S.pad * 1.2)}px;text-align:${S.align}">${head}${lines}</div></div></div>`, key: 'build' + L.idx };
          }
          const l1 = it ? it.a : L.text.line1;
          const l2 = it ? it.b || '' : L.text.line2;
          return { html: textBoxHtml(L, l1, l2, { item: it }), media: textBoxMedia(L, it), swap: L.listMode === 'cycle' && L.items.length ? 'i' + i : '' };
        }
        case 'clock': {
          const [t, date, d] = clockText(L);
          if (L.clock.layout === 'analog') {
            const hr = ((d.getUTCHours() % 12) + d.getUTCMinutes() / 60) * 30,
              mn = (d.getUTCMinutes() + d.getUTCSeconds() / 60) * 6,
              sc = d.getUTCSeconds() * 6;
            const ticks = Array.from({ length: 12 }, (_, k) => `<line x1="50" y1="6" x2="50" y2="${k % 3 ? 11 : 15}" stroke="${S.color}" stroke-width="${k % 3 ? 1.5 : 3}" transform="rotate(${k * 30} 50 50)"/>`).join('');
            const sz = Math.min(L.w, L.h);
            return {
              html: `<div style="width:${sz}px;height:${sz}px;margin:0 auto;border-radius:50%;background:${boxBg(S)};${S.border ? `border:${S.border}px solid ${S.borderColor};` : ''}box-sizing:border-box${S.boxShadow ? ';box-shadow:0 8px 24px rgba(0,0,0,.5)' : ''}"><svg viewBox="0 0 100 100" width="100%" height="100%">${ticks}<line x1="50" y1="50" x2="50" y2="27" stroke="${S.color}" stroke-width="4.5" stroke-linecap="round" transform="rotate(${hr} 50 50)"/><line x1="50" y1="50" x2="50" y2="15" stroke="${S.color}" stroke-width="3" stroke-linecap="round" transform="rotate(${mn} 50 50)"/>${L.clock.seconds ? `<line x1="50" y1="56" x2="50" y2="12" stroke="${S.accent}" stroke-width="1.4" transform="rotate(${sc} 50 50)"/>` : ''}<circle cx="50" cy="50" r="3" fill="${S.accent}"/></svg></div>`,
            };
          }
          return { html: textBoxHtml(L, t, date), media: textBoxMedia(L) };
        }
        case 'countdown': {
          const c = L.cd;
          const left = cdLeft(L);
          const big = cdStr(L);
          const total = c.mode === 'up' ? 0 : Math.max(1, c.total || c.seconds * 1000);
          const frac = c.mode === 'up' ? 0 : Math.max(0, Math.min(1, left / total));
          const zero = c.mode !== 'up' && left <= 0;
          const fin = c.final && c.mode !== 'up' && left > 0 && left <= 10000;
          const col = fin ? c.finalColor : S.color;
          const cls = zero && c.zeroAt && serverNow() - c.zeroAt < 1200 ? ' gx-burst' : fin ? ' gx-final' : '';
          let core;
          if (c.layout === 'ring') {
            const sz = Math.min(L.w, S.fixed ? L.h : L.w) * (S.fixed ? 0.62 : 1);
            const r = 44,
              circ = 2 * Math.PI * r;
            core = `<div class="${cls.trim()}" style="position:relative;width:${sz}px;height:${sz}px;margin:0 auto"><svg viewBox="0 0 100 100" width="100%" height="100%" style="transform:rotate(-90deg)"><circle cx="50" cy="50" r="${r}" fill="${S.fixed ? 'none' : rgba(S.bg, S.bgAlpha)}" stroke="${rgba(S.color, 0.15)}" stroke-width="6"/><circle cx="50" cy="50" r="${r}" fill="none" stroke="${fin ? c.finalColor : S.accent}" stroke-width="6" stroke-linecap="round" stroke-dasharray="${circ}" stroke-dashoffset="${circ * (1 - frac)}"/></svg><div style="position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center"><div style="${textCss(L, true)};color:${col};font-size:${Math.round(sz * 0.24)}px">${esc(big)}</div>${c.label ? `<div style="${textCss(L, false, true)};font-size:${Math.round(sz * 0.08)}px;letter-spacing:.1em">${esc(c.label)}</div>` : ''}</div></div>`;
          } else if (c.layout === 'tiles') {
            const tiles = big.split('').map((ch) => (/\d/.test(ch) ? `<div class="gx-tile1" style="background:${rgba(S.bg, Math.max(0.85, S.bgAlpha))};border-radius:${Math.round(S.size * 0.12)}px;${S.boxShadow ? 'box-shadow:0 6px 18px rgba(0,0,0,.5);' : ''}">${esc(ch)}</div>` : `<div>${esc(ch)}</div>`)).join('');
            core = `${c.label ? `<div style="${textCss(L, false, true)};text-align:center;margin-bottom:.3em;letter-spacing:.2em">${esc(c.label)}</div>` : ''}<div class="gx-tiles${cls}" style="${textCss(L, true)};color:${col}">${tiles}</div>`;
          } else if (c.layout === 'bar') {
            core = `<div class="gx-box${cls}" style="${boxCss(S)};display:block;padding:${Math.round(S.pad * 0.7)}px ${S.pad}px;width:100%"><div style="display:flex;justify-content:space-between;align-items:baseline;gap:1em"><div style="${textCss(L, false, true)}">${esc(c.label)}</div><div style="${textCss(L, true)};color:${col}">${esc(big)}</div></div><div style="height:${Math.max(6, Math.round(S.size2 * 0.35))}px;background:${rgba(S.color, 0.15)};border-radius:99px;margin-top:${Math.round(S.size2 * 0.4)}px;overflow:hidden"><div style="height:100%;width:${(1 - frac) * 100}%;background:${fin ? c.finalColor : S.accent};border-radius:99px"></div></div></div>`;
          } else {
            const h = textBoxHtml({ ...L, style: { ...S, color: col } }, big, c.label, { labelFirst: true });
            core = cls ? `<div class="${cls.trim()}" style="${S.fixed ? 'height:100%' : ''}">${h}</div>` : h;
            return { html: core, media: textBoxMedia(L) };
          }
          if (S.fixed) {
            // full-page countdown: colour, picture or video behind, numbers in the middle
            const bgPic = L.image ? '<i data-m="bgimg" class="gx-media"></i>' : '';
            const vid = L.video ? '<i data-m="video" class="gx-media"></i>' : '';
            return { html: `<div style="position:absolute;inset:0;background:${boxBg(S)};border-radius:${radii(S)};overflow:hidden">${bgPic}${vid}</div><div style="position:relative;height:100%;display:flex;flex-direction:column;align-items:center;justify-content:center">${core}</div>`, media: { ...(L.image ? { bgimg: [L.image, 'image', L.fit] } : {}), ...(L.video ? { video: [L.video, 'video', L.videoFit] } : {}) } };
          }
          return { html: core };
        }
        case 'full': {
          const bg = `<div class="gx-media" style="background:${boxBg(S)};border-radius:${radii(S)}"></div>`;
          const m = {};
          let pic = '';
          if (L.image) {
            pic = '<i data-m="bgimg" class="gx-media"></i>';
            m.bgimg = [L.image, 'image', L.fit];
          }
          if (L.video) {
            pic += '<i data-m="video" class="gx-media"></i>';
            m.video = [L.video, 'video', L.videoFit];
          }
          const al = S.align === 'center' ? 'center' : S.align === 'right' ? 'flex-end' : 'flex-start';
          const txt = `<div class="gx-ftxt" style="padding:${S.pad}px;text-align:${S.align};align-items:${al}"><div class="gx-l1" style="${textCss(L, true)}">${esc(L.text.line1)}</div><div class="gx-l2" style="${textCss(L, false, true)}">${esc(L.text.line2)}</div></div>`;
          return { html: bg + pic + txt, media: m, align: al };
        }
        case 'image': {
          const i = itemIdx(L);
          const id = i >= 0 && L.items[i].img ? L.items[i].img : L.video || L.image;
          if (!id) return { html: '', empty: true };
          if (L.shape3d.t !== 'none' && !/\.(mp4|webm|mov)$/.test(id)) return shape3d(L, id);
          if (L.warp.t === 'wave' && !/\.(mp4|webm|mov)$/.test(id)) return wave(L, id);
          return {
            html: `<div style="position:absolute;inset:0;background:${boxBg(S)};border-radius:${radii(S)};overflow:hidden;${S.border ? `border:${S.border}px solid ${S.borderColor};` : ''}${S.boxShadow ? 'box-shadow:0 10px 30px rgba(0,0,0,.45);' : ''}"><i data-m="pic" class="gx-img"></i>${L.shimmer ? '<div class="gx-sh"></div>' : ''}</div>`,
            media: { pic: [id, /\.(mp4|webm|mov)$/.test(id) ? 'video' : 'image', L.fit] },
            swap: L.listMode === 'cycle' && L.items.length ? 'i' + i : '',
          };
        }
        case 'ticker':
          return ticker(L);
        case 'shape': {
          const sh = L.shape;
          const fill = rgba(S.bg, S.bgAlpha);
          if (sh.t === 'icon') return { html: `<div style="width:100%;height:100%">${iconSvg(sh.icon, fill)}</div>` };
          if (sh.t === 'emoji') return { html: `<div style="width:100%;height:100%;display:flex;align-items:center;justify-content:center;font-size:${Math.round(Math.min(L.w, L.h) * 0.82)}px;line-height:1;font-family:'Segoe UI Emoji','Apple Color Emoji','Noto Color Emoji',sans-serif">${esc(sh.emoji)}</div>` };
          if (sh.t === 'arrow') return { html: `<svg viewBox="0 0 100 40" preserveAspectRatio="none" width="100%" height="100%"><path d="M0 14h70V2l30 18-30 18V26H0z" fill="${fill}"/></svg>` };
          if (sh.t === 'line') return { html: `<div style="position:absolute;left:0;right:0;top:50%;height:${Math.max(1, S.border || 6)}px;transform:translateY(-50%);background:${fill};border-radius:99px"></div>` };
          return { html: `<div style="position:absolute;inset:0;background:${boxBg(S)};border-radius:${sh.t === 'circle' ? '50%' : radii(S)};${S.border ? `border:${S.border}px solid ${S.borderColor};` : ''}${S.boxShadow ? 'box-shadow:0 10px 30px rgba(0,0,0,.45);' : ''}">${L.shimmer ? '<div class="gx-sh"></div>' : ''}</div>` };
        }
        case 'qr': {
          const q = window.QR ? window.QR.svg(L.qr.text, L.qr.dark, L.qr.light) : '';
          const cap = L.text.line1 ? `<div class="gx-l1" style="${textCss(L, true)};text-align:center;margin-top:${Math.round(S.pad * 0.5)}px">${esc(L.text.line1)}</div>` : '';
          return { html: `<div style="position:absolute;inset:0;background:${boxBg(S)};border-radius:${radii(S)};padding:${S.pad}px;box-sizing:border-box;display:flex;flex-direction:column;${S.boxShadow ? 'box-shadow:0 10px 30px rgba(0,0,0,.45);' : ''}"><div style="flex:1 1 auto;min-height:0;display:flex;justify-content:center">${q}</div>${cap}</div>` };
        }
        case 'poll': {
          const sum = L.items.reduce((a, x) => a + (x.n || 0), 0) || 1;
          const rows = L.items
            .map((x) => {
              const pct = Math.round(((x.n || 0) * 100) / sum);
              return `<div style="margin-top:${Math.round(S.size2 * 0.5)}px"><div style="display:flex;justify-content:space-between;${textCss(L, false, true)}"><span>${esc(x.a)}</span><b>${pct}%</b></div><div style="height:${Math.round(S.size2 * 0.55)}px;background:${rgba(S.color, 0.12)};border-radius:99px;overflow:hidden;margin-top:4px"><div style="height:100%;width:${pct}%;background:${S.accent};border-radius:99px;transition:width .8s ease"></div></div></div>`;
            })
            .join('');
          return { html: `<div class="gx-box" style="${boxCss(S)};display:block;padding:${S.pad}px;width:100%;box-sizing:border-box"><div class="gx-l1" style="${textCss(L, true)}">${esc(L.poll.question)}</div>${rows}</div>` };
        }
        case 'score': {
          const sc = L.score;
          const team = (name, color, val) => `<div style="display:flex;align-items:stretch"><div style="background:${color};color:#fff;font-family:${fontOf(L)};font-weight:800;font-size:${S.size2}px;display:flex;align-items:center;padding:0 .6em;${S.upper ? 'text-transform:uppercase;' : ''}">${esc(name)}</div><div style="${textCss(L, true)};min-width:1.6em;text-align:center;padding:0 .25em;background:${rgba(S.bg, S.bgAlpha)}">${val}</div></div>`;
          const clock = L.cd.seconds ? `<div style="${textCss(L, false, true)};padding:0 .6em;display:flex;align-items:center;gap:.5em"><span>${esc(sc.period)}</span><b style="color:${S.color}">${esc(cdStr(L))}</b></div>` : sc.period ? `<div style="${textCss(L, false, true)};padding:0 .6em;display:flex;align-items:center">${esc(sc.period)}</div>` : '';
          return { html: `<div style="display:inline-flex;align-items:stretch;background:${rgba(S.bg, S.bgAlpha)};border-radius:${radii(S)};overflow:hidden;${S.boxShadow ? 'box-shadow:0 8px 24px rgba(0,0,0,.5);' : ''}">${team(sc.a, sc.ca, sc.sa)}${team(sc.b, sc.cb, sc.sb)}${clock}</div>` };
        }
        case 'weather': {
          const w = state && state.weatherNow;
          const temp = w ? w.temp + '°' + (w.unit || '') : '--°';
          const place = state && state.page && state.page.weather && state.page.weather.place ? state.page.weather.place.split(',')[0] : '';
          const ic = `<div style="width:${Math.round(S.size * 1.2)}px;height:${Math.round(S.size * 1.3)}px;flex:none;margin-right:.3em">${weatherSvg(w ? w.code : 3, S.color)}</div>`;
          return { html: `<div class="gx-row" style="justify-content:${S.align === 'center' ? 'center' : S.align === 'right' ? 'flex-end' : 'flex-start'}"><div class="gx-box" style="${boxCss(S)};align-items:center;padding:${Math.round(S.pad * 0.6)}px ${S.pad}px">${ic}<div><div class="gx-l1" style="${textCss(L, true)}">${esc(temp)}</div>${place && L.text.line2 !== '-' ? `<div class="gx-l2" style="${textCss(L, false, true)}">${esc(L.text.line2 || place)}</div>` : ''}</div></div></div>` };
        }
      }
      return { html: '' };
    }
    function ticker(L) {
      const S = L.style,
        T = L.ticker;
      const sep = `<span style="color:${S.accent};padding:0 .9em">${esc(T.sep)}</span>`;
      const run = L.items.map((x) => `<span>${esc(x.a)}</span>`).join(sep) + sep;
      const lab = T.label ? `<div style="flex:none;display:flex;align-items:center;padding:0 .7em;background:${T.labelBg};color:${T.labelColor};font-family:${fontOf(L)};font-weight:900;font-size:${Math.round(S.size * 0.85)}px;letter-spacing:.05em;${S.slant ? `clip-path:polygon(0 0,100% 0,calc(100% - ${S.slant}px) 100%,0 100%);padding-right:${S.slant + 14}px;` : ''}position:relative;z-index:2">${esc(T.label)}</div>` : '';
      let end = '';
      if (T.clock || T.temp) {
        const [t] = clockText(L);
        const w = state && state.weatherNow;
        end = `<div style="flex:none;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:0 .8em;background:${S.bg2 || S.tier2Bg};font-family:${fontOf(L)};color:${S.color};line-height:1.05"><b style="font-size:${Math.round(S.size * 0.8)}px">${T.clock ? esc(t.replace(/ (AM|PM)$/, '')) : ''}</b>${T.temp && w ? `<span style="font-size:${Math.round(S.size * 0.5)}px;color:${S.color2}">${w.temp}°${w.unit}</span>` : ''}</div>`;
      }
      return {
        html: `<div style="display:flex;height:${L.h}px;border-radius:${radii(S)};overflow:hidden;${S.border ? `border-top:${S.border}px solid ${S.borderColor};` : ''}${S.boxShadow ? 'box-shadow:0 -4px 20px rgba(0,0,0,.4);' : ''}">${lab}<div class="gx-tkv" style="flex:1 1 auto;position:relative;overflow:hidden;background:${boxBg({ ...S, bg2: '' })}">${L.video ? '<i data-m="video" class="gx-media"></i>' : ''}<div class="gx-strip" data-speed="${T.speed}" style="${textCss(L, false, true)};font-size:${S.size}px;color:${S.color};font-weight:${S.bold ? 700 : 500}">${run}${run}</div></div>${end}</div>`,
        media: L.video ? { video: [L.video, 'video', L.videoFit] } : {},
        ticker: true,
      };
    }
    // 3D shapes from one picture: a can (cylinder), a globe, a coin, a card that turns, a cube, a gentle tilt
    function shape3d(L, id) {
      const t = L.shape3d;
      const dur = (22 - 2 * t.speed).toFixed(1) + 's';
      const url = `url('${fileUrl(id)}')`;
      const w = L.w,
        h = L.h;
      if (t.t === 'can') {
        const N = 48,
          D = w,
          R = D / 2,
          C = Math.PI * D,
          sw = C / N,
          tex = C / t.wraps;
        let strips = '';
        for (let i = 0; i < N; i++) {
          const a = (i * 360) / N;
          const x = (i - N / 2 + 0.5) * sw;
          strips += `<div class="gx-st" style="left:${(D - sw) / 2}px;width:${sw + 1.2}px;height:${h}px;background:${url} ${-i * sw}px 0/${tex}px ${h}px repeat-x;--cyl:rotateY(${a}deg) translateZ(${R}px) translateX(0px);--flat:rotateY(0deg) translateZ(0px) translateX(${x}px)"></div>`;
        }
        return {
          html: `<div class="gx-3d"><div class="gx-can" style="width:${D}px;height:${h}px;--fs:${(1 / Math.PI) * t.wraps}"><div class="gx-spin" style="width:${D}px;height:${h}px;--d:${dur};--tilt:${-t.tilt}deg">${strips}</div></div><div class="gx-canshade" style="background:linear-gradient(90deg,rgba(0,0,0,.6),rgba(0,0,0,.05) 28%,rgba(255,255,255,.16) 42%,rgba(0,0,0,0) 58%,rgba(0,0,0,.6))"></div></div>`,
        };
      }
      if (t.t === 'globe') {
        const D = Math.min(w, h);
        return { html: `<div class="gx-3d"><div style="width:${D}px;height:${D}px;border-radius:50%;background:${url} 0 0/${D * 2}px ${D}px repeat-x;animation:gxglobe ${dur} linear infinite;--gw:${-D * 2}px;box-shadow:inset ${-D * 0.08}px ${-D * 0.06}px ${D * 0.2}px rgba(0,0,0,.55),0 10px 30px rgba(0,0,0,.35);position:relative"><div style="position:absolute;inset:0;border-radius:50%;background:radial-gradient(circle at 34% 30%,rgba(255,255,255,.42),rgba(255,255,255,0) 32%,rgba(0,0,0,0) 55%,rgba(0,0,0,.55))"></div></div></div>` };
      }
      if (t.t === 'coin' || t.t === 'card') {
        const back = t.back ? `url('${fileUrl(t.back)}')` : url;
        const anim = t.t === 'coin' ? `gxcoin ${dur} linear infinite` : `gxcard ${(t.speed > 5 ? 6 : 10).toFixed(0)}s ease-in-out infinite`;
        const r = t.t === 'coin' ? '50%' : radii(L.style);
        return { html: `<div class="gx-3d"><div style="position:relative;width:${w}px;height:${h}px;transform-style:preserve-3d;animation:${anim}"><div class="gx-face" style="background-image:${url};border-radius:${r}"></div><div class="gx-face" style="background-image:${back};border-radius:${r};transform:rotateY(180deg)"></div></div></div>` };
      }
      if (t.t === 'cube') {
        const faces = [0, 1, 2, 3].map((k) => (t.faces[k] ? `url('${fileUrl(t.faces[k])}')` : url));
        const s = Math.min(w, h);
        return { html: `<div class="gx-3d"><div class="gx-spin" style="width:${s}px;height:${s}px;--d:${dur};--tilt:${-t.tilt}deg">${faces.map((f, k) => `<div class="gx-face" style="background-image:${f};transform:rotateY(${k * 90}deg) translateZ(${s / 2}px)"></div>`).join('')}</div></div>` };
      }
      // tilt
      return { html: `<div class="gx-3d"><div style="width:${w}px;height:${h}px;background:${url} center/${L.fit === 'fill' ? '100% 100%' : L.fit} no-repeat;animation:gxtilt ${dur} ease-in-out infinite;--tl:${Math.max(4, Math.abs(t.tilt))}deg;border-radius:${radii(L.style)}"></div></div>` };
    }
    // a flag waving on a pole: the picture in thin strips, each rising and falling a little later than the last
    function wave(L, id) {
      const t = L.warp;
      const N = 40,
        w = L.w,
        h = L.h;
      const period = (4.2 - t.speed * 0.32).toFixed(2);
      let s = '';
      for (let i = 0; i < N; i++) {
        const k = t.pole === 'right' ? (N - 1 - i) / (N - 1) : i / (N - 1);
        const amp = ((t.size / 10) * h * 0.09 * (0.15 + 0.85 * k)).toFixed(1);
        const delay = (-(t.pole === 'right' ? N - 1 - i : i) / N) * period * 1.6;
        s += `<div class="gx-ws" style="left:${((i * w) / N).toFixed(2)}px;width:${(w / N + 1.5).toFixed(2)}px;background-image:url('${fileUrl(id)}');background-size:${w}px ${h}px;background-position:${(-i * w) / N}px 0;--a:${amp}px;--sh:${((t.shade / 10) * 0.28 * (0.3 + 0.7 * k)).toFixed(3)};--d:${period}s;animation-delay:${delay.toFixed(2)}s"></div>`;
      }
      return { html: `<div class="gx-wave">${s}</div>` };
    }

    // ripple / heat shimmer for anything: an SVG displacement filter that moves on its own
    function warpFilter(L) {
      const t = L.warp;
      const fid = 'gxw-' + L.id;
      let f = svgDefs.querySelector('#' + CSS.escape(fid));
      if (t.t !== 'ripple' && t.t !== 'heat') {
        if (f) f.remove();
        return '';
      }
      const key = t.t + t.speed + t.size;
      if (!f || f.dataset.k !== key) {
        if (f) f.remove();
        const dur = (14 - t.speed).toFixed(1) + 's';
        const freq = t.t === 'ripple' ? ['0.006 0.04', '0.009 0.05', '0.006 0.04'] : ['0.02 0.09', '0.025 0.11', '0.02 0.09'];
        f = document.createElementNS('http://www.w3.org/2000/svg', 'filter');
        f.id = fid;
        f.dataset.k = key;
        f.setAttribute('x', '-5%');
        f.setAttribute('y', '-5%');
        f.setAttribute('width', '110%');
        f.setAttribute('height', '110%');
        f.innerHTML = `<feTurbulence type="${t.t === 'ripple' ? 'fractalNoise' : 'turbulence'}" baseFrequency="${freq[0]}" numOctaves="2" seed="3"><animate attributeName="baseFrequency" dur="${dur}" values="${freq.join(';')}" repeatCount="indefinite"/></feTurbulence><feDisplacementMap in="SourceGraphic" scale="${(t.size * (t.t === 'ripple' ? 3.2 : 1.6)).toFixed(1)}" xChannelSelector="R" yChannelSelector="G"/>`;
        svgDefs.appendChild(f);
      }
      return `url(#${fid})`;
    }

    // motion effects: each one its own wrapper, so several can run at once
    function fxKey(L) {
      return JSON.stringify(L.fx) + '|' + L.x + '|' + L.w;
    }
    function fxWrap(L, ew) {
      const key = fxKey(L);
      if (ew.dataset.k === key && ew.querySelector('.gx-c')) return ew.querySelector('.gx-c');
      const old = ew.querySelector('.gx-c');
      ew.dataset.k = key;
      ew.innerHTML = '';
      let host = ew;
      L.fx.forEach((f) => {
        if (f.t === 'shimmer') return; // drawn inside the box
        const d = document.createElement('div');
        d.className = 'gx-e';
        const sp = (11 - f.speed) * 0.6 + 0.6;
        const z = f.size;
        let a;
        switch (f.t) {
          case 'spin':
            a = `gxfx-spin ${(sp * 2).toFixed(2)}s linear infinite`;
            break;
          case 'pulse':
            a = `gxfx-pulse ${(sp * 0.5).toFixed(2)}s ease-in-out infinite alternate`;
            d.style.setProperty('--k', String(1 + z * 0.03));
            break;
          case 'breathe':
            a = `gxfx-breathe ${(sp * 1.2).toFixed(2)}s ease-in-out infinite alternate`;
            d.style.setProperty('--k', String(1 + z * 0.012));
            break;
          case 'bounce':
            a = `gxfx-bounce ${(sp * 0.6).toFixed(2)}s infinite`;
            d.style.setProperty('--m', -z * 6 + 'px');
            break;
          case 'float':
            a = `gxfx-float ${(sp * 2).toFixed(2)}s ease-in-out infinite`;
            d.style.setProperty('--m', -z * 4 + 'px');
            break;
          case 'wiggle':
            a = `gxfx-wiggle ${(sp * 0.25).toFixed(2)}s ease-in-out infinite`;
            d.style.setProperty('--r', z * 1.2 + 'deg');
            break;
          case 'glow':
            a = `gxfx-glow ${(sp * 0.7).toFixed(2)}s ease-in-out infinite alternate`;
            d.style.setProperty('--g', z * 4 + 'px');
            d.style.setProperty('--gc', L.style.accent);
            break;
          case 'path':
            a = `gxfx-path ${(sp * 3).toFixed(2)}s linear infinite`;
            d.style.setProperty('--from', -(L.x + L.w) + 'px');
            d.style.setProperty('--to', W - L.x + 'px');
            break;
        }
        d.style.animation = a;
        if (f.t === 'spin') d.style.transformOrigin = '50% 50%';
        host.appendChild(d);
        host = d;
      });
      const c = old || document.createElement('div');
      c.className = 'gx-c';
      host.appendChild(c);
      return c;
    }

    /* ---------- build: each part moves in on its own ---------- */
    // which movement each part makes, for each build style ("all" = a graphic with no separate parts)
    const BUILD = {
      wipe: { box: 'mask', box2: 'mask', line: 'grow', logo: 'pop', text: 'slide', text2: 'slide', tab: 'mask', li: 'slide', deco: 'pop', all: 'mask' },
      slide: { box: 'slide', box2: 'slide', line: 'grow', logo: 'slide', text: 'slide', text2: 'slide', tab: 'slide', li: 'slide', deco: 'pop', all: 'slide' },
      pop: { box: 'pop', box2: 'pop', line: 'grow', logo: 'pop', text: 'rise', text2: 'rise', tab: 'pop', li: 'rise', deco: 'pop', all: 'pop' },
      rise: { box: 'fade', box2: 'fade', line: 'grow', logo: 'rise', text: 'rise', text2: 'rise', tab: 'rise', li: 'rise', deco: 'pop', all: 'rise' },
      drop: { box: 'drop', box2: 'drop', line: 'grow', logo: 'drop', text: 'drop', text2: 'drop', tab: 'drop', li: 'drop', deco: 'pop', all: 'drop' },
      draw: { box: 'open', box2: 'open', line: 'grow', logo: 'pop', text: 'rise', text2: 'rise', tab: 'mask', li: 'rise', deco: 'pop', all: 'open' },
      type: { box: 'mask', box2: 'mask', line: 'grow', logo: 'pop', text: 'type', text2: 'type', tab: 'mask', li: 'type', deco: 'pop', all: 'type' },
      blur: { box: 'blur', box2: 'blur', line: 'grow', logo: 'blur', text: 'blur', text2: 'blur', tab: 'blur', li: 'blur', deco: 'pop', all: 'blur' },
      flip: { box: 'flip', box2: 'flip', line: 'grow', logo: 'flip', text: 'flip', text2: 'flip', tab: 'flip', li: 'flip', deco: 'pop', all: 'flip' },
    };
    const RANK = { box: 0, line: 1, box2: 1, logo: 1, tab: 2, text: 2, text2: 3, li: 2, deco: 4, all: 0 };
    const SMOOTH = ['mask', 'grow', 'growy', 'open', 'fade', 'type'];
    function motionTimes(L) {
      const tin = Math.max(150, L.animMs || 550);
      const st = L.stagger == null ? 90 : L.stagger;
      return { tin, tout: L.buildOut === 'cut' ? 0 : Math.round(tin * 0.7), st };
    }
    // mark the parts: their order, and the movement in and out
    function markParts(L, c) {
      let parts = [...c.querySelectorAll('.gx-p')];
      if (!parts.length && c.firstElementChild) {
        c.firstElementChild.classList.add('gx-p');
        c.firstElementChild.dataset.r = 'all';
        parts = [c.firstElementChild];
      }
      c.querySelectorAll('.gx-li').forEach((x, k) => {
        x.classList.add('gx-p');
        x.dataset.r = 'li';
        x.dataset.k = String(k);
      });
      parts = [...c.querySelectorAll('.gx-p')];
      const map = BUILD[L.build] || BUILD.slide;
      let n = 0;
      parts.forEach((x) => {
        const r = x.dataset.r || 'all';
        let an = map[r] || 'fade';
        if (an === 'grow' && x.dataset.v) an = 'growy';
        const outs = { fade: 'fade', slide: 'slide', wipe: r === 'line' ? 'grow' : 'mask', pop: 'pop', drop: 'drop', cut: 'fade' };
        let ao = L.buildOut === 'reverse' || !outs[L.buildOut] ? an : outs[L.buildOut];
        if (ao === 'grow' && x.dataset.v) ao = 'growy';
        const i = (RANK[r] || 0) + (r === 'li' ? +x.dataset.k : 0);
        n = Math.max(n, i);
        x.style.setProperty('--i', String(i));
        x.style.setProperty('--an', 'gxb-' + (an === 'type' ? 'mask' : an));
        x.style.setProperty('--ao', 'gxb-' + (ao === 'type' ? 'mask' : ao));
        if (SMOOTH.includes(an)) x.dataset.sm = '1'; else delete x.dataset.sm;
        if (an === 'type') x.dataset.ty = '1'; else delete x.dataset.ty;
      });
      return n;
    }
    function startMotion(el, L, dir) {
      clearTimeout(el._moT);
      el.classList.remove('gx-enter', 'gx-leave');
      void el.offsetWidth; // let the last movement end before the next one starts
      const t = motionTimes(L);
      const n = el._n || 0;
      el._mo = dir;
      const total = dir === 'in' ? t.tin + n * t.st + 80 : t.tout ? t.tout + (n * t.st) / 2 + 80 : 0;
      el._moEnd = Date.now() + total;
      el._moT = setTimeout(() => {
        el._mo = '';
        el.classList.remove('gx-enter', 'gx-leave');
      }, total);
    }

    function paint(L, el, force) {
      const S = L.style;
      if (opts.out && L.out !== 'both' && L.out !== opts.out) {
        el.style.display = 'none';
        return;
      }
      el.style.display = '';
      // its time to leave has passed: take it down here too, even if the booth computer can't be reached
      // lyrics: a blank or cleared slide takes the whole graphic down until there are words again
      const isOn = L.on && !(L.offAt && serverNow() > L.offAt + 1000) && (!isLyr(L) || !!opts.still || !!ppText());
      const build = L.build && !opts.still ? L.build : '';
      el._L = L;
      if (build) {
        if (isOn && !el._on) startMotion(el, L, 'in');
        else if (!isOn && el._on) startMotion(el, L, 'out');
        const t = motionTimes(L);
        el.style.setProperty('--tin', t.tin + 'ms');
        el.style.setProperty('--tout', t.tout + 'ms');
        el.style.setProperty('--st', t.st + 'ms');
        el.style.setProperty('--ease', `cubic-bezier(.18,${(1 + 0.45 * (L.energy == null ? 1 : L.energy)).toFixed(2)},.4,1)`);
      } else if (el._mo) {
        clearTimeout(el._moT);
        el._mo = '';
      }
      el._on = isOn;
      const moCls = build && el._mo === 'in' ? ' gx-enter' : build && el._mo === 'out' ? ' gx-leave' : '';
      el.className = 'gx k-' + L.kind + (build ? ' a-build' + moCls : ' a-' + L.anim) + (isOn ? ' gx-on' : '') + (L.id === sel ? ' gx-sel' : '') + (msel.has(L.id) ? ' gx-msel' : '') + (L.kind === 'full' ? ' gx-full' : '') + (L.locked ? ' gx-lock' : '');
      el.style.setProperty('--t', (L.animMs || 0) + 'ms');
      // "all the way off": how far this graphic has to go to be fully off the screen (with room for its shadow)
      el.style.setProperty('--ox', (L.anim === 'off-left' ? -Math.max(0, L.x + L.w + 80) : L.anim === 'off-right' ? Math.max(0, W - L.x + 80) : 0) + 'px');
      el.style.setProperty('--oy', (L.anim === 'off-down' ? Math.max(0, H - L.y + 80) : 0) + 'px');
      // off and faded out: stop its animations and videos so it costs nothing (the designer shows the picked one)
      const awake = isOn || (opts.ghosts && (L.id === sel || msel.has(L.id) || !stage.classList.contains('gx-only')));
      clearTimeout(el._sleep);
      if (awake) el.classList.remove('gx-sleep');
      else el._sleep = setTimeout(() => el.classList.add('gx-sleep'), build ? Math.max(60, (el._moEnd || 0) - Date.now() + 60) : (L.animMs || 0) + 60);
      el._awake = awake;
      el.style.left = L.x + 'px';
      el.style.top = L.y + 'px';
      el.style.width = L.w + 'px';
      const fixedH = ['image', 'full', 'shape', 'qr', 'ticker'].includes(L.kind) || S.fixed || (L.kind === 'clock' && L.clock.layout === 'analog');
      el.style.height = fixedH ? L.h + 'px' : '';
      const tf = el.firstChild;
      tf.style.transform = (L.rot ? `rotate(${L.rot}deg) ` : '') + (L.flipX || L.flipY ? `scale(${L.flipX ? -1 : 1},${L.flipY ? -1 : 1})` : '');
      tf.style.opacity = L.opacity < 1 ? String(L.opacity) : '';
      tf.style.height = fixedH ? '100%' : 'auto';
      tf.firstChild.style.height = fixedH ? '100%' : 'auto';
      const c = fxWrap(L, tf.firstChild);
      c.style.height = fixedH ? '100%' : 'auto';
      c.style.filter = warpFilter(L);
      L.shimmer = L.fx.some((f) => f.t === 'shimmer');
      const p = piece(L);
      const key = p.html + '|' + (p.swap || '') + '|' + (build ? [build, L.buildOut].join(',') : '');
      el.classList.toggle('gx-empty', !!p.empty);
      if (force || c.dataset.h !== key) {
        const swapNow = p.swap && c.dataset.swap && c.dataset.swap !== p.swap;
        c.dataset.h = key;
        c.dataset.swap = p.swap || '';
        c.innerHTML = p.html;
        if (L.shimmer) {
          const shimSpeed = (L.fx.find((f) => f.t === 'shimmer') || {}).speed || 5;
          c.querySelectorAll('.gx-sh').forEach((x) => x.style.setProperty('--d', (11 - shimSpeed) * 0.5 + 1 + 's'));
        }
        // put the kept pictures and videos back in place
        Object.entries(p.media || {}).forEach(([k, [id, kind, fit]]) => {
          const slot = c.querySelector(`[data-m="${k}"]`);
          if (!slot) return;
          const m = mediaEl(L, k, id, kind, fit);
          m.className = slot.className;
          if (slot.dataset.r) m.dataset.r = slot.dataset.r;
          else delete m.dataset.r;
          ['--i', '--an', '--ao'].forEach((v) => m.style.removeProperty(v));
          m.style.cssText = slot.style.cssText + `;object-fit:${fit || 'cover'};display:block`;
          if (k === 'pic' || k === 'bgimg' || k === 'video') {
            m.style.width = '100%';
            m.style.height = '100%';
          }
          slot.replaceWith(m);
          if (m.tagName === 'VIDEO' && m.paused) {
            const pr = m.play();
            if (pr && pr.catch) pr.catch((e) => playFail(m, m.dataset.vid || 'video', e));
          }
        });
        if (swapNow) {
          // lyrics: only the words change, the box or picture behind them stays still
          const sw = p.lyrics ? c.querySelector('.gx-l1') : c.firstElementChild;
          if (sw) sw.classList.add('gx-swap');
        }
        if (build) {
          el._n = markParts(L, c);
          c.style.setProperty('--n', String(el._n));
          el.style.setProperty('--n', String(el._n));
        }
        c.querySelectorAll('.gx-ws,.gx-st,.gx-face').forEach((x) => {
          // pictures drawn as backgrounds (wave, 3D) don't say when they fail: check once
          const u = /url\(["']?([^"')]+)["']?\)/.exec(x.style.backgroundImage || '');
          if (u && !x.dataset.chk) {
            x.dataset.chk = '1';
            const im = new Image();
            im.onerror = () => report('could not show a picture here');
            im.src = u[1];
          }
        });
        if (p.ticker) {
          const strip = c.querySelector('.gx-strip');
          if (strip) strip.dataset.w = String(strip.scrollWidth / 2);
        }
        if (S.fitText && !p.lyrics) fitText(c);
      }
      if (p.lyrics && S.fitText) fitLyrics(L, el, c);
      c.querySelectorAll('video').forEach((v) => {
        if (el._awake) {
          if (v.paused) {
            const pr = v.play();
            if (pr && pr.catch) pr.catch((e) => playFail(v, v.dataset.vid || 'video', e));
          }
        } else if (!v.paused) setTimeout(() => !el._awake && v.pause(), (L.animMs || 0) + 60);
      });
    }
    // long names shrink to fit their box instead of running off it
    function fitText(c) {
      c.querySelectorAll('.gx-nowrap').forEach((t) => {
        let fs = parseFloat(t.style.fontSize) || 40;
        const min = fs * 0.45;
        let guard = 30;
        while (t.scrollWidth > t.clientWidth + 1 && fs > min && guard--) {
          fs *= 0.94;
          t.style.fontSize = fs.toFixed(1) + 'px';
        }
      });
    }
    function fonts() {
      const key = JSON.stringify((state.fonts || []).map((f) => f.id)) + JSON.stringify((state.links || []).filter((f) => f.kind === 'font').map((f) => f.id));
      if (key === fontsKey) return;
      fontsKey = key;
      const all = [...(state.fonts || []), ...(state.links || []).filter((f) => f.kind === 'font')];
      fontStyle.textContent = all.map((f) => `@font-face{font-family:"${f.family}";src:url('${fileUrl(f.id)}');font-display:block}`).join('\n');
      if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => state && update(state, true));
    }
    // Graphics don't use video (the GoStream's media players can't play it): a graphic shows its picture or color instead
    const VID = /\.(mp4|webm|mov)$/i;
    function noVideo(L) {
      if (!L.video && !VID.test(L.image || '') && !VID.test(L.bgImage || '') && !(L.items || []).some((x) => VID.test((x && x.img) || ''))) return L;
      return { ...L, video: '', image: VID.test(L.image || '') ? '' : L.image, bgImage: VID.test(L.bgImage || '') ? '' : L.bgImage, items: (L.items || []).map((x) => (x && VID.test(x.img || '') ? { ...x, img: '' } : x)) };
    }
    function update(s, force) {
      if (s && s.layers) s = { ...s, layers: s.layers.map(noVideo) };
      state = s;
      if (ppText()) ppLast = ppText();
      offset = s.now - Date.now();
      vers = new Map((s.links || []).filter((l) => l.v).map((l) => [l.id, l.v]));
      fonts();
      const seen = new Set();
      s.layers.forEach((L, i) => {
        seen.add(L.id);
        const el = els.get(L.id) || build(L);
        els.set(L.id, el);
        el.style.zIndex = String(i + 1);
        paint(L, el, force);
      });
      els.forEach((el, id) => {
        if (!seen.has(id)) {
          el.remove();
          els.delete(id);
          [...media.keys()].forEach((k) => k.startsWith(id + '|') && media.delete(k));
        }
      });
    }
    // clocks, countdowns and lists that change by themselves
    if (!opts.still)
      setInterval(() => {
        if (!state) return;
        state.layers.forEach((L) => {
          const el = els.get(L.id);
          if (!el || (!el._awake && !(L.on && L.offAt))) return;
          if (L.on && L.offAt && serverNow() > L.offAt + 1000 && el.classList.contains('gx-on')) return paint(L, el);
          if (L.kind === 'clock' || L.kind === 'countdown' || L.kind === 'score' || (L.kind === 'ticker' && L.ticker.clock) || (L.listMode === 'cycle' && L.items.length)) paint(L, el);
        });
      }, 200);
    // tickers scroll at their own speed, smoothly
    let t0 = performance.now();
    function frame(t) {
      els.forEach((el) => {
        if (!el._awake) return;
        const strip = el.querySelector('.gx-strip');
        if (!strip) return;
        const w = +strip.dataset.w || strip.scrollWidth / 2;
        if (!w) return;
        const sp = +strip.dataset.speed || 100;
        const x = (((t - t0) / 1000) * sp) % w;
        strip.style.transform = `translateX(${-x}px)`;
      });
      requestAnimationFrame(frame);
    }
    if (!opts.still) requestAnimationFrame(frame);
    return {
      update,
      select(id, multi) {
        sel = id;
        msel = new Set(multi || []);
        if (state) update(state);
      },
      layerEl: (id) => els.get(id),
      // play a graphic's way in again (the designer's ▶ button); nothing goes to air
      replay(id) {
        const el = els.get(id);
        if (!el || !el._L) return;
        const L = el._L;
        if (L.build) {
          startMotion(el, L, 'in');
          el.classList.add('gx-enter');
        } else {
          el.style.transition = 'none';
          el.classList.remove('gx-on');
          void el.offsetWidth;
          el.style.transition = '';
          el.classList.add('gx-on');
        }
      },
      fmtLeft,
      fmtUp,
      cdLeft: (L) => cdLeft(L),
      serverNow,
    };
  }
  window.GFX = { scripture, mount, W, H, ICONS, fmtLeft, fmtUp };
})();
