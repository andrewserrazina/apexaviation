// Apex Advantage platform landing page (APEX-MKT-003).
// Records page views and clicks only. Registration and purchase conversions
// stay with the pages that confirm those actions succeeded (portal-login.html
// fires registration_completed after the account function returns success).
// UTM tags are captured site-wide by analytics-events.js (first and last
// touch in localStorage), so links on this page are never rewritten.
(function () {
  var PAGE = 'apex_advantage_training';

  function track(name, props) {
    if (window.apexTrack) window.apexTrack(name, Object.assign({ landing_page: PAGE }, props || {}));
  }

  document.querySelectorAll('a[data-aat-cta]').forEach(function (link) {
    link.addEventListener('click', function () {
      track('apex_landing_cta_clicked', { cta_location: link.dataset.aatCta, destination: link.dataset.aatDest });
    });
  });

  var demo = document.getElementById('aatDemo');
  if (demo) {
    var demoSeen = false;
    demo.addEventListener('toggle', function () {
      if (demo.open && !demoSeen) { demoSeen = true; track('product_preview_viewed', { preview: 'sample_question' }); }
    });
  }

  var reel = document.getElementById('aatReel');
  if (reel) reel.addEventListener('playing', function () { track('apex_landing_video_played', { video: 'systems_lab_demo' }); }, { once: true });

  // Commercial: never autoplays, never starts with sound; the poster returns if the file fails.
  var holder = document.getElementById('aatVideo');
  var src = holder && holder.dataset.videoSrc;
  if (src) {
    var watch = document.getElementById('aatWatch');
    if (watch) watch.hidden = false;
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
    video.addEventListener('playing', function () { track('apex_landing_video_played', { video: 'commercial' }); }, { once: true });
    holder.replaceChildren(video);
  }

  track('landing_page_viewed');
})();
