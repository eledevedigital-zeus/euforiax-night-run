/* VS_CONFIG — configuración de EFX Night Run (EuforiaX): cupón, estilos, personaje y productos del carrusel.
   Para cambiar el cupón o los productos se edita SOLO este archivo. */
(function () {
  'use strict';

  var UTM = 'utm_source=efx-night-run&utm_medium=juego&utm_campaign=efx15';

  /* Premio único: el mismo cupón para todos los que completan E·F·X a tiempo. */
  var coupon = {
    code: 'EFX15',
    discount: '15%',
    minPurchase: '$50.000',
    validUntil: '28/02/2027',
    site: 'euforiax.com.ar',
    storeUrl: 'https://euforiax.com.ar/'
  };

  /* Estilos de ropa (inspirados en productos reales de la tienda). productId = producto del carrusel ligado al estilo. */
  var styles = [
    { id: 'fetish',   name: { es: 'Fetish',          en: 'Fetish' },         tag: { es: 'Arnés y antifaz',               en: 'Harness & mask' },        productId: '384068803', accent: '#ff2bd6' },
    { id: 'sado',     name: { es: 'Sado',            en: 'Sado' },           tag: { es: 'Látex, tachas y esposas',       en: 'Latex, studs & cuffs' },  productId: '384057329', accent: '#e11d48' },
    { id: 'gatubela', name: { es: 'Gatúbela',        en: 'Catwoman' },       tag: { es: 'Catsuit, orejas y antifaz',     en: 'Catsuit, ears & mask' },  productId: '384069468', accent: '#7b2cff' },
    { id: 'raso',     name: { es: 'Raso & puntilla', en: 'Satin & lace' },   tag: { es: 'Rojo pasión y puntilla',        en: 'Passion red & lace' },    productId: '384070679', accent: '#ff3b5c' },
    { id: 'harness',  name: { es: 'Bóxer + arnés',   en: 'Boxer + harness' }, tag: { es: 'Eco cuero, torso al aire',     en: 'Faux leather, bare chest' }, productId: '384068145', accent: '#ff8a00' },
    { id: 'drag',     name: { es: 'Drag Diva',       en: 'Drag Diva' },      tag: { es: 'Plataformas, brillo y peluca',  en: 'Platforms, glitter & wig' }, productId: null,      accent: '#ffd1f3' }
  ];

  /* Cuerpos: cualquier cuerpo puede usar cualquier estilo. */
  var bodies = [
    { id: 'curvy',    name: { es: 'Curvy',     en: 'Curvy' } },
    { id: 'slim',     name: { es: 'Esbelto',   en: 'Slim' } },
    { id: 'athletic', name: { es: 'Atlético',  en: 'Athletic' } },
    { id: 'broad',    name: { es: 'Robusto',   en: 'Broad' } }
  ];
  /* Tonos de piel (de más claro a más oscuro). */
  var skins = ['#f6d5c0', '#e8b896', '#c98f66', '#9a6340', '#5e3a24'];
  /* Colores de acento elegibles. */
  var accents = [
    { id: '#ff2bd6', name: { es: 'Fucsia',   en: 'Fuchsia' } },
    { id: '#7b2cff', name: { es: 'Violeta',  en: 'Violet' } },
    { id: '#ffd1f3', name: { es: 'Rosa',     en: 'Pink' } },
    { id: '#ff3b5c', name: { es: 'Rojo',     en: 'Red' } },
    { id: '#2bd9ff', name: { es: 'Celeste',  en: 'Cyan' } },
    { id: '#c9ced6', name: { es: 'Cromo',    en: 'Chrome' } }
  ];

  /* Productos del carrusel final (datos de Tiendanube, precios en ARS).
     img: URL de la foto del producto; mientras sea null se muestra una tarjeta ilustrada con ícono de categoría.
     promo: precio con descuento (el precio normal se muestra tachado). cat: categoría, para el ícono. */
  var products = [
    { id: '384068803', name: 'Arnés choker de pecho Afrodita negro Mordisco', price: 19999, promo: null, cat: 'lenceria-bdsm',
      url: 'https://euforiax.com.ar/productos/arnes-choker-de-pecho-afrodita-negro-mordisco-9uc1d', img: null },
    { id: '384057329', name: 'Disfraz sado Mordisco', price: 49999, promo: null, cat: 'lenceria-bdsm',
      url: 'https://euforiax.com.ar/productos/disfraz-sado-mordisco-m22v7', img: null },
    { id: '384069468', name: 'Disfraz de gatúbela Catwoman Mordisco', price: 42999, promo: null, cat: 'disfraces',
      url: 'https://euforiax.com.ar/productos/disfraz-de-gatubela-catwoman-mordisco-1eudm', img: null },
    { id: '384070679', name: 'Antifaz y pezoneras de raso y puntilla rojo pasión Infarta Sens', price: 28999, promo: null, cat: 'lenceria',
      url: 'https://euforiax.com.ar/productos/antifaz-y-pezoneras-de-raso-y-puntilla-rojo-pasion-infarta-sens-s87ya', img: null },
    { id: '384068145', name: 'Arnés unisex regulable eco cuero negro Infarta Fetish', price: 24999, promo: null, cat: 'lenceria-bdsm',
      url: 'https://euforiax.com.ar/productos/arnes-unisex-regulable-eco-cuero-negro-infarta-fetish-1ikfm', img: null },
    { id: '257622980', name: 'Succionador vibrador Infarta amouva', price: 129990, promo: null, cat: 'juguetes',
      url: 'https://euforiax.com.ar/productos/succionador-vibrador-infarta-amouva', img: null },
    { id: '253373506', name: 'Gel lubricante íntimo neutro 200 ml Sextual', price: 15368, promo: null, cat: 'lubricantes',
      url: 'https://euforiax.com.ar/productos/gel-lubricante-intimo-neutro-200ml', img: null },
    { id: '249013611', name: 'Juego de cartas Kamasutra 50 posiciones Sexitive', price: 21028, promo: 16822, cat: 'juegos',
      url: 'https://euforiax.com.ar/productos/juego-de-cartas-kamasutra-50-posiciones-sexitive', img: null },
    { id: '253373310', name: 'Limpiador líquido de juguetes Toy Cleaner Premium Fly Night x 120 ml', price: 11248, promo: null, cat: 'cuidado',
      url: 'https://euforiax.com.ar/productos/toy-cleaner-limpiador-de-juguetes-premium-spray-120ml', img: null }
  ];

  function findStyle(id) {
    for (var i = 0; i < styles.length; i++) if (styles[i].id === id) return styles[i];
    return styles[0];
  }
  /* Link a la ficha del producto con los UTM de la campaña. */
  function productLink(p) {
    var u = (p && p.url) || coupon.storeUrl;
    return u + (u.indexOf('?') >= 0 ? '&' : '?') + UTM;
  }
  /* Productos en orden de aparición: primero el ligado al estilo elegido. */
  function productsFor(styleId) {
    var st = findStyle(styleId), first = null, rest = [];
    products.forEach(function (p) { if (st && p.id === st.productId) first = p; else rest.push(p); });
    return first ? [first].concat(rest) : rest;
  }

  window.VS_CONFIG = {
    brand: 'EuforiaX',
    gameName: 'EFX Night Run',
    levelId: 'efx-night',
    minAge: 18,
    seconds: 60,
    leadsEndpoint: null,
    couponEndpoint: null,
    coupon: coupon,
    styles: styles,
    bodies: bodies,
    skins: skins,
    accents: accents,
    products: products,
    utm: UTM,
    storeUrl: coupon.storeUrl,
    privacyUrl: '#',
    termsUrl: '#',
    defaultLang: 'es',
    findStyle: findStyle,
    productLink: productLink,
    productsFor: productsFor
  };
})();
