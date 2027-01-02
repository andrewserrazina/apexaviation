// Apex Advantage checkride landing page (APEX-WEB-001).
// Records page views and clicks only. Lead, signup and purchase conversions
// stay with the pages that confirm those actions succeeded.
(function () {
  var PAGE = 'apex_advantage_checkride';

  function track(name, props) {
    if (window.apexTrack) window.apexTrack(name, Object.assign({ landing_page: PAGE }, props || {}));
  }

  // The assessment saves UTM values from its own URL, so carry the ad's tags
  // across. UTMs are never invented for this internal hop.
  var incoming = new URLSearchParams(window.location.search);
  var carried = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term']
    .filter(function (key) { return incoming.get(key); });
  if (carried.length) {
    document.querySelectorAll('a[data-aac-dest="readiness_assessment"]').forEach(function (link) {
      var url = new URL(link.getAttribute('href'), window.location.href);
      carried.forEach(function (key) { url.searchParams.set(key, incoming.get(key)); });
      link.setAttribute('href', url.pathname + url.search);
    });
  }

  document.querySelectorAll('a[data-aac-cta]').forEach(function (link) {
    link.addEventListener('click', function () {
      track('apex_landing_cta_clicked', { cta_location: link.dataset.aacCta, destination: link.dataset.aacDest });
    });
  });

  var demo = document.getElementById('aacDemo');
  if (demo) {
    var demoSeen = false;
    demo.addEventListener('toggle', function () {
      if (demo.open && !demoSeen) { demoSeen = true; track('product_preview_viewed', { preview: 'sample_question' }); }
    });
  }

  var holder = document.getElementById('aacVideo');
  var src = holder && holder.dataset.videoSrc;
  if (src) {
    var poster = Array.prototype.slice.call(holder.childNodes);
    var video = document.createElement('video');
    video.controls = true;
    video.playsInline = true;
    video.preload = 'none';
    video.poster = holder.querySelector('img').getAttribute('src');
    video.setAttribute('aria-label', holder.dataset.videoTitle);
    var source = document.createElement('source');
    source.src = src;
    video.appendChild(source);
    if (holder.dataset.videoCaptions) {
      var captions = document.createElement('track');
      captions.kind = 'captions';
      captions.srclang = 'en';
      captions.label = 'English';
      captions.src = holder.dataset.videoCaptions;
      captions.default = true;
      video.appendChild(captions);
    }
    source.addEventListener('error', function () { holder.replaceChildren.apply(holder, poster); });
    video.addEventListener('playing', function () { track('apex_landing_video_played'); }, { once: true });
    holder.replaceChildren(video);
  }

  track('landing_page_viewed');
})();
