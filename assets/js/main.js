const menuBtn = document.getElementById("menuBtn");
const navLinks = document.getElementById("navLinks");

if (menuBtn && navLinks) {
  const closeMenu = () => {
    navLinks.classList.remove("open");
    menuBtn.setAttribute("aria-expanded", "false");
    menuBtn.textContent = "☰";
  };

  menuBtn.addEventListener("click", () => {
    const isOpen = navLinks.classList.toggle("open");
    menuBtn.setAttribute("aria-expanded", String(isOpen));
    menuBtn.textContent = isOpen ? "✕" : "☰";
  });

  navLinks.querySelectorAll("a").forEach((link) => {
    link.addEventListener("click", closeMenu);
  });

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") closeMenu();
  });

  document.addEventListener("click", (event) => {
    if (!navLinks.contains(event.target) && !menuBtn.contains(event.target)) closeMenu();
  });

  window.addEventListener("resize", () => {
    if (window.innerWidth > 760) closeMenu();
  });
}

// Subtle entrance animation; content remains visible if motion is reduced or JS is unavailable.
const revealTargets = document.querySelectorAll(
  ".section-head, .feature, .format-box, .disclaimer, .stat"
);
if ("IntersectionObserver" in window && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
  revealTargets.forEach((element) => element.classList.add("reveal-ready"));
  const observer = new IntersectionObserver((entries, activeObserver) => {
    entries.forEach((entry) => {
      if (entry.isIntersecting) {
        entry.target.classList.add("revealed");
        activeObserver.unobserve(entry.target);
      }
    });
  }, { threshold: 0.12 });
  revealTargets.forEach((element) => observer.observe(element));
}

/* Live Play Online lobby */
(async function loadHomeAuctionRooms(){
 const host=document.getElementById("homePublicRooms");if(!host)return;
 const API="https://ipl-auction-rooms-api.nitish-3.workers.dev/api";
 const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
 async function refresh(){
  try{
   const response=await fetch(API+"/rooms");if(!response.ok)throw new Error("rooms unavailable");
   const data=await response.json(),rooms=data.rooms||[];
   host.innerHTML=rooms.length?rooms.slice(0,6).map(room=>'<article class="home-room-card"><div class="home-room-top"><span class="home-room-state '+(room.status==="live"?"is-live":"is-waiting")+'">'+(room.status==="live"?"● LIVE AUCTION":"◷ WAITING")+'</span><span class="home-room-count">'+room.players_count+'/10 TEAMS</span></div><h3>'+esc(room.name)+'</h3><p>Room ID: '+esc(room.code)+' · '+esc(room.host_name)+'</p><a href="room/?id='+encodeURIComponent(room.code)+'">Open room →</a></article>').join(""):'<div class="home-room-empty">No public rooms right now. Create a room and invite your friends!</div>';
  }catch(e){host.innerHTML='<div class="home-room-empty">Public rooms are temporarily unavailable. Open Play Online to retry.</div>';}
 }
 await refresh();setInterval(()=>{if(!document.hidden)refresh();},20000);
})();
