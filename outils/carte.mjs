// Carte « Où nous trouver » de l'accueil (demande du 2026-12-10) : comme celle de BVM Rénovation, sans le contour rouge.
// Plan OpenStreetMap, zone de livraison (Belgique + Luxembourg) entourée en or MCN, extérieur grisé, point sur l'entrepôt.
// Remplace la carte Google. Lancé à la fin de copier-site.mjs ; peut aussi être lancé seul : node carte.mjs
// Contour : outils/zone-livraison.json (Natural Earth 10m, domaine public), copié dans docs/assets/.
import fs from 'node:fs/promises';
import path from 'node:path';
import * as cheerio from 'cheerio';

const OUT = path.join(import.meta.dirname, '..', 'docs');
const ENTREPOT = { lat: 50.87287, lng: 4.29564 }; // Rue Nestor Martin 301, 1082 Berchem-Sainte-Agathe (OpenStreetMap)

await fs.mkdir(path.join(OUT, 'assets'), { recursive: true });
await fs.copyFile(path.join(import.meta.dirname, 'zone-livraison.json'), path.join(OUT, 'assets', 'zone-livraison.json'));

const file = path.join(OUT, 'index.html');
const $ = cheerio.load(await fs.readFile(file, 'utf8'));

if (!$('#mcn-zone-map').length) {
  $('.mcn-loc__map').html(
    `<div class="mcn-loc__zone" id="mcn-zone-map" role="img" aria-label="Carte de la Belgique et du Luxembourg, zone de livraison de MCN Volaille, avec notre entrepôt à Berchem-Sainte-Agathe (Bruxelles)" data-geo="/assets/zone-livraison.json" data-lat="${ENTREPOT.lat}" data-lng="${ENTREPOT.lng}"></div>`
  );

  $('head').append(`<style id="mcn-zone-style">
  .mcn-loc__zone { position: absolute; inset: 0; background: #e8e6dc; }
  .mcn-loc__zone.leaflet-container { font: inherit; z-index: 0; }
  .mcn-loc__zone .leaflet-control-attribution { font-size: .65rem; background: rgba(255,255,255,.75); }
  .mcn-loc__zone .mcn-zone-label { background: #141414; color: #fff; border: 0; border-radius: 9999px; padding: .3rem .8rem; font-weight: 600; font-size: .8rem; box-shadow: 0 4px 12px rgba(0,0,0,.25); }
  .mcn-loc__zone .mcn-zone-label::before { border-top-color: #141414; }
</style>`);

  $('body').append(`<script id="mcn-zone-script">
(function(){
  var el=document.getElementById("mcn-zone-map");if(!el)return;
  var GOLD="#D4AF37",INK="#141414";
  function go(){
    if(el.dataset.done)return;el.dataset.done=1;
    var css=document.createElement("link");css.rel="stylesheet";css.href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css";css.crossOrigin="";document.head.appendChild(css);
    var s=document.createElement("script");s.src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js";s.crossOrigin="";
    s.onload=function(){
      var map=L.map(el,{scrollWheelZoom:false,dragging:!L.Browser.mobile,attributionControl:false,zoomSnap:0.25});
      L.control.attribution({prefix:false}).addAttribution('&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>').addTo(map);
      L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",{maxZoom:18}).addTo(map);
      fetch(el.dataset.geo).then(function(r){return r.json();}).then(function(g){
        var world=[[90,-180],[90,180],[-90,180],[-90,-180]];
        var holes=[];(g.geometry.type==="MultiPolygon"?g.geometry.coordinates:[g.geometry.coordinates]).forEach(function(p){holes.push(p[0].map(function(c){return [c[1],c[0]];}));});
        L.polygon([world].concat(holes),{stroke:false,fillColor:INK,fillOpacity:.22,interactive:false}).addTo(map);
        var zone=L.geoJSON(g,{style:{color:GOLD,weight:4,opacity:1,fillColor:GOLD,fillOpacity:.07},interactive:false}).addTo(map);
        map.fitBounds(zone.getBounds(),{padding:[16,16]});
        L.circleMarker([+el.dataset.lat,+el.dataset.lng],{radius:8,color:GOLD,weight:3,fillColor:INK,fillOpacity:1})
          .bindTooltip("MCN Volaille · entrepôt",{permanent:true,direction:"top",offset:[0,-10],className:"mcn-zone-label"}).addTo(map);
      });
    };
    document.head.appendChild(s);
  }
  if("IntersectionObserver" in window){var io=new IntersectionObserver(function(e){if(e[0].isIntersecting){io.disconnect();go();}},{rootMargin:"300px"});io.observe(el);}else go();
})();
</script>`);

  await fs.writeFile(file, $.html());
}

console.log('Carte : zone de livraison Belgique + Luxembourg.');
