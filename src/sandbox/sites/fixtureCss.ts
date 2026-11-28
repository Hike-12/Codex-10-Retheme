export const fixtureCss = `
  *{box-sizing:border-box}
  html{scroll-behavior:auto}
  body{margin:0;background:#f9fafb;color:#222b37;font:15px/1.55 Arial,sans-serif}
  h1,h2,p{margin:0 0 .6em}
  h1{font-size:clamp(28px,4.5vw,47px);line-height:1.06;letter-spacing:-.03em}
  h2{font-size:20px;line-height:1.2}
  small,.eyebrow,.byline{font-size:12px}
  .eyebrow{margin-bottom:10px;color:#495b74;letter-spacing:.09em;font-weight:700}
  .byline{color:#526176}
  .lede{font-size:17px;color:#4c5869;max-width:56ch}
  a{color:#2459b5;text-decoration:underline;text-underline-offset:2px}
  button,select,input{font:inherit;background:#fff;color:#374153;border:1px solid #bbc5d0;padding:6px 10px;border-radius:5px}
  button{cursor:pointer;background:#e4ebff;color:#1f3671;font-weight:700}
  :focus-visible{outline:2px solid #6476ee;outline-offset:2px}
  .site-nav{position:sticky;z-index:2;top:0;display:flex;align-items:center;gap:12px;padding:12px clamp(12px,3vw,25px);background:#fff;border-bottom:1px solid #cdd6e0;box-shadow:0 2px 8px #1a214015}
  .site-nav nav{display:flex;gap:10px;flex:1;flex-wrap:wrap}
  .site-nav a{font-size:13px}
  .site-nav button{font-size:12px;white-space:nowrap}
  .site-nav .brand{display:flex;align-items:center;gap:6px;font-size:17px;white-space:nowrap}
  .brand svg{width:26px;height:26px;flex:none}
  .site-wrap{max-width:1000px;margin:0 auto;padding:clamp(15px,4vw,34px)}
  .docs-grid{display:grid;grid-template-columns:146px minmax(0,1fr);gap:24px}
  .docs-nav{display:grid;align-content:start;gap:8px;font-size:12px;border-right:1px solid #c4cedc;padding-right:10px}
  .docs-nav small{font-size:10px;font-weight:bold}
  .docs-article{min-width:0}
  .docs-article h2{margin-top:20px}
  .callout{display:flex;gap:8px;padding:12px;background:#e8f0ff;border:1px solid #a9bfef;border-radius:6px}
  .callout p{margin:0}
  pre,code{font-family:Consolas,monospace}
  pre{max-width:100%;overflow:auto;background:#252f40;color:#f0f4fa;border:1px solid #405070;border-radius:7px;padding:12px;font-size:13px}
  .syntax-key{color:#ff9bcf}.syntax-string{color:#93e6ad}.syntax-comment{color:#a9bad4}
  .card{background:#e7edf4;border:1px solid #c8d3df;border-radius:8px;box-shadow:0 8px 18px #13274314;padding:14px}
  .dashboard > .card,.dashboard > .kpis{margin-top:14px}
  .kpis,.products{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px}
  .kpis h2{margin:5px 0;font-size:clamp(16px,3vw,24px)}
  .badge{display:inline-block;color:#16523b;background:#ccebd7;border-radius:12px;padding:2px 6px;font-size:11px;margin:0}
  .warning{background:#f8e3a7;color:#6d4c08}
  .fixture-row{display:flex;gap:8px;align-items:center;justify-content:space-between}
  .fixture-row label{font-size:12px}
  .chart{display:block;width:100%;max-height:160px;margin:8px 0 0}
  .table-wrap{overflow:auto} table{border-collapse:collapse;width:100%}
  th,td{font-size:13px;text-align:left;padding:7px;border-bottom:1px solid #aabbd0;white-space:nowrap}
  dialog{width:min(350px,calc(100% - 20px));border:1px solid #aabbd0;border-radius:8px;padding:18px;background:#fbfcff;color:#222b37}
  dialog::backdrop{background:#14223999}
  dialog form,dialog label{display:grid;gap:6px}
  .feed{max-width:690px}.post{margin:0 0 12px}
  .author{display:flex;gap:8px;align-items:center;margin-bottom:10px}.author div{display:grid}
  .avatar{width:34px;height:34px;border-radius:50%;object-fit:cover}
  .post-img{display:block;width:100%;aspect-ratio:2.1;object-fit:cover;border-radius:6px;margin-bottom:10px}
  .thread{border-left:2px solid #8ba3bc;margin:10px 0 0 11px;padding:6px 10px}
  .product{padding:0;overflow:hidden}.product img{display:block;width:100%;aspect-ratio:1.15;object-fit:cover}
  .product > div{padding:10px}.product p{color:#46546c}
  .store-tools{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin:14px 0}
  #cart[open]{margin:0 0 0 auto;min-height:100%;border-radius:0}
  [hidden]{display:none!important}
  @media(max-width:590px){.docs-grid{grid-template-columns:1fr;gap:12px}.docs-nav{display:none}.kpis,.products{gap:6px}.card{padding:9px}.product{padding:0}.site-nav{gap:8px}.site-nav nav{gap:6px}}
  @media(max-width:390px){.products{grid-template-columns:1fr 1fr}.kpis{grid-template-columns:1fr}.site-nav nav{display:none}.site-nav button{margin-left:auto}}
`
