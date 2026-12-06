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

/* Live Play Online lobby and aggregate public presence */
(async function loadHomeAuctionRooms(){
 const host=document.getElementById("homePublicRooms");if(!host)return;
 const API="https://ipl-auction-rooms-api.nitish-3.workers.dev/api";
 const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
 const setText=(id,value)=>{const el=document.getElementById(id);if(el)el.textContent=value;};
 async function refresh(){
  try{
   const response=await fetch(API+"/rooms",{cache:"no-store"});if(!response.ok)throw new Error("rooms unavailable");
   const data=await response.json(),rooms=data.rooms||[];
   const online=rooms.reduce((sum,room)=>sum+Math.max(0,Number(room.online_count)||0),0);
   setText("homeOnlineCount",online.toLocaleString("en-IN"));
   setText("lobbyOnlineCount",online.toLocaleString("en-IN"));
   setText("lobbyRoomCount",rooms.length+" PUBLIC "+(rooms.length===1?"ROOM":"ROOMS"));
   host.innerHTML=rooms.length?rooms.slice(0,6).map(room=>{
    const live=room.status==="live";
    return '<article class="home-room-card"><div class="home-room-top"><span class="home-room-state '+(live?"is-live":"is-waiting")+'"><i></i>'+(live?"LIVE AUCTION":"WAITING ROOM")+'</span><span class="home-room-count">'+esc(room.players_count||0)+'/10 TEAMS</span></div><h3>'+esc(room.name||"IPL 2027 Auction")+'</h3><p>HOSTED BY '+esc(room.host_name||"MANAGER")+'</p><div class="room-card-bottom"><span>ROOM ID <b>'+esc(room.code)+'</b></span><a href="room/?id='+encodeURIComponent(room.code)+'">JOIN ROOM <span>→</span></a></div></article>';
   }).join(""):'<div class="home-room-empty"><strong>No public rooms right now</strong><span>Be the first to create an auction and invite your friends.</span><a href="room/?mode=create">CREATE A ROOM →</a></div>';
  }catch(e){
   setText("homeOnlineCount","—");setText("lobbyOnlineCount","—");setText("lobbyRoomCount","ROOM STATUS UNAVAILABLE");
   host.innerHTML='<div class="home-room-empty"><strong>Could not load public rooms</strong><span>Please try again in a moment.</span><a href="room/?mode=public">OPEN PLAY ONLINE →</a></div>';
  }
 }
 await refresh();setInterval(()=>{if(!document.hidden)refresh();},15000);
 document.addEventListener("visibilitychange",()=>{if(!document.hidden)refresh();});
})();
