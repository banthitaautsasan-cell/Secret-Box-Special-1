// ===== CONFIG: filenames used as names (script will use file names directly) =====
const models = [
  { id:'001', file:'item01.mp4' },
  { id:'002', file:'item02.mp4' },
  { id:'003', file:'item03.mp4' },
  { id:'004', file:'item04.mp4' },
  { id:'005', file:'item05.mp4' },
  { id:'006', file:'item06.mp4' },
  { id:'007', file:'item07.mp4' },
  { id:'008', file:'item08.mp4' },
  { id:'009', file:'item09.mp4' },
  { id:'010', file:'item10.mp4' },
  { id:'011', file:'Secret.mp4', secret:true }
];

// If you have Google Apps Script URL, set it here. For now can be left as "" while testing UI.
const SHEET_API_URL = ""; // ถ้าจะ test recording -> ใส่ URL ที่ deploy แล้ว

// ===== DOM =====
const nameInput = document.getElementById("playerName");
const startBtn = document.getElementById("startBtn");
const intro = document.getElementById("intro");
const game = document.getElementById("game");
const remainingCount = document.getElementById("remainingCount");
const itemsBadge = document.getElementById("itemsBadge");
const playerLabelName = document.getElementById("playerLabelName");
const shuffleBtn = document.getElementById("shuffleBtn");
const claimBtn = document.getElementById("claimBtn");
const resultName = document.getElementById("resultName");
const assetVideo = document.getElementById("assetVideo");
const modal = document.getElementById("modal");
const modalMessage = document.getElementById("modalMessage");
const modalClose = document.getElementById("modalClose");

// state
let pool = [...models];
let currentPick = null;
let playerName = "";
let locked = false; // localStorage lock flag

// utility: show modal (safe: won't show on load accidentally)
function showModal(msg){
  modalMessage.textContent = msg;
  modal.classList.remove("hidden");
  modal.setAttribute("aria-hidden","false");
}
function closeModal(){
  modal.classList.add("hidden");
  modal.setAttribute("aria-hidden","true");
}
modalClose.addEventListener("click", closeModal);

// update UI counts
function updateRemaining(){
  remainingCount.textContent = pool.length;
  const secrets = pool.filter(i=>i.secret).length;
  itemsBadge.textContent = `${pool.length} Items · ${secrets} Secret`;
}

// START pressed
startBtn.addEventListener("click", ()=>{
  const name = nameInput.value.trim();
  if(!name){
    showModal("กรุณากรอกชื่อก่อนเริ่ม");
    return;
  }
  // lock check: per-browser only
  if(localStorage.getItem("secretbox_claimed")){
    showModal("เบราว์เซอร์นี้เคย claim ไปแล้ว (ล็อกไว้)");
    return;
  }

  playerName = name;
  playerLabelName.textContent = playerName;
  // show game area
  intro.classList.add("hidden");
  document.getElementById("game").classList.remove("hidden");
  updateRemaining();
  shuffleBtn.disabled = false;
  claimBtn.disabled = true;
  currentPick = null;
  resultName.textContent = "—";
});

// SHUFFLE: quick cycle then final pick
shuffleBtn.addEventListener("click", async ()=>{
  if(pool.length === 0) { showModal("หมดไอเท็มแล้ว"); return; }
  shuffleBtn.disabled = true;
  claimBtn.disabled = true;
  resultName.textContent = "...";
  // quick flicker
  for(let i=0;i<7;i++){
    const r = Math.floor(Math.random()*pool.length);
    assetVideo.src = pool[r].file;
    await shortPlay();
  }
  // final pick
  const idx = Math.floor(Math.random()*pool.length);
  currentPick = pool[idx];
  assetVideo.src = currentPick.file;
  await playFullOrTimeout();
  // show file name (ตามที่อายบอก ไม่เปลี่ยน)
  resultName.textContent = currentPick.file;
  claimBtn.disabled = false;
  shuffleBtn.disabled = false;
});

// short play (non-blocking safety)
function shortPlay(){
  return new Promise(res=>{
    assetVideo.currentTime = 0;
    assetVideo.play().catch(()=>{});
    setTimeout(()=>{ assetVideo.pause(); res(); }, 220);
  });
}
function playFullOrTimeout(){
  return new Promise(res=>{
    assetVideo.currentTime = 0;
    const finished = ()=>{ assetVideo.onended = null; res(); };
    assetVideo.onended = finished;
    assetVideo.play().catch(()=>{ setTimeout(res, 1200); });
    // safety timeout to avoid stuck videos
    setTimeout(()=>{ if(!assetVideo.paused){ assetVideo.pause(); res(); } }, 3500);
  });
}

// CLAIM: must press to lock and send to Sheet (if URL provided)
claimBtn.addEventListener("click", async ()=>{
  if(!currentPick){
    showModal("ยังไม่มีไอเท็มที่สุ่มได้");
    return;
  }
  claimBtn.disabled = true;
  showModal("กำลังบันทึกผลการ claim...");

  // prepare payload
  const payload = {
    name: playerName || "",
    item_id: currentPick.id,
    item_name: currentPick.file, // ใช้ชื่อไฟล์ตรง ๆ ตามคำสั่งอาย
    rarity: currentPick.secret? "SECRET":"COMMON",
    time: new Date().toISOString()
  };

  // if no SHEET_API_URL set, just simulate success (UI flow test)
  if(!SHEET_API_URL || SHEET_API_URL.trim()===""){
    // simulate success: lock this browser, remove from pool
    localStorage.setItem("secretbox_claimed","1");
    pool = pool.filter(it=>it.id !== currentPick.id);
    updateRemaining();
    closeModal();
    showModal("You got: " + payload.item_name + " (local test)");
    claimBtn.disabled = true;
    shuffleBtn.disabled = true;
    return;
  }

  // send to Google Apps Script (doPost)
  try{
    const res = await fetch(SHEET_API_URL, {
      method: "POST",
      mode: "cors",
      headers: { "Content-Type":"application/json" },
      body: JSON.stringify(payload)
    });
    if(res.ok){
      // success path
      localStorage.setItem("secretbox_claimed","1");
      pool = pool.filter(it=>it.id !== currentPick.id);
      updateRemaining();
      closeModal();
      showModal("You got: " + payload.item_name);
      shuffleBtn.disabled = true;
      claimBtn.disabled = true;
    } else {
      closeModal();
      showModal("Failed to record claim — please try again.");
      claimBtn.disabled = false;
    }
  } catch(err){
    console.error(err);
    closeModal();
    showModal("Error: cannot send claim. เช็ค URL หรือสิทธิ์ของ Apps Script.");
    claimBtn.disabled = false;
  }
});

// On page load: ensure game hidden, modal hidden, input focused
document.addEventListener("DOMContentLoaded", ()=>{
  document.getElementById("game").classList.add("hidden");
  closeModal();
  nameInput.focus();
});