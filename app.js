const DB_NAME="faith-fitness-focus", DB_VERSION=1;
let db, editingType=null, pendingTaskId=null;
const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)];
const todayKey=()=>{const d=new Date();return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;};
const dateLabel=d=>new Date(d+"T12:00:00").toLocaleDateString(undefined,{weekday:"long",month:"short",day:"numeric"});
function openDB(){return new Promise((resolve,reject)=>{const req=indexedDB.open(DB_NAME,DB_VERSION);req.onupgradeneeded=()=>{const d=req.result;for(const name of ["habits","tasks","notes","prayers","health","meta"])if(!d.objectStoreNames.contains(name))d.createObjectStore(name,{keyPath:"id",autoIncrement:true});};req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);});}
function all(store){return new Promise((res,rej)=>{const r=db.transaction(store).objectStore(store).getAll();r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error);});}
function put(store,obj){return new Promise((res,rej)=>{const tx=db.transaction(store,"readwrite");const r=tx.objectStore(store).put(obj);r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error);});}
function del(store,id){return new Promise((res,rej)=>{const tx=db.transaction(store,"readwrite");tx.objectStore(store).delete(Number(id));tx.oncomplete=res;tx.onerror=()=>rej(tx.error);});}
function metaGet(key){return new Promise(res=>{const r=db.transaction("meta").objectStore("meta").get(key);r.onsuccess=()=>res(r.result?.value);});}
async function metaSet(key,value){await put("meta",{id:key,value});}
function esc(s=""){return String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
function empty(msg){return `<div class="empty">${msg}</div>`;}
function switchTab(tab){$$(".tab").forEach(b=>b.classList.toggle("active",b.dataset.tab===tab));$$(".panel").forEach(p=>p.classList.toggle("active",p.id===tab));}
$$(".tab").forEach(b=>b.addEventListener("click",()=>{switchTab(b.dataset.tab);render();}));
function editor(title,fields,save){
  $("#editorTitle").textContent=title;
  $("#editorFields").innerHTML=fields;
  const dialog=$("#editor");
  const close=()=>dialog.close();
  $("#editorClose").onclick=close;
  $("#editorCancel").onclick=close;
  $("#editorSave").onclick=async()=>{
    const form=$("#editorForm");
    if(!form.reportValidity())return;
    const button=$("#editorSave");
    button.disabled=true;
    try{
      const values=Object.fromEntries([...$("#editorFields").querySelectorAll("[name]")].map(x=>[x.name,x.value]));
      await save(values);
      close();
      await render();
    }catch(err){
      console.error("Could not save item:",err);
      alert("Sorry, this item could not be saved. Please try again.");
    }finally{button.disabled=false;}
  };
  dialog.showModal();
}
function addHabit(){editor("Add a habit",`<label>Habit name</label><input name="title" required placeholder="e.g. Bible reading"><label>Category</label><select name="category"><option>Faith</option><option>Health</option><option>Personal</option><option>Home</option></select>`,async v=>put("habits",{title:v.title,category:v.category,active:true,doneDates:[]}));}
function addTask(prefill=todayKey()){editor("Add a task",`<label>Task</label><input name="title" required placeholder="e.g. Grocery shopping"><label>Due date</label><input type="date" name="date" value="${prefill}" required>`,async v=>put("tasks",{title:v.title,date:v.date,done:false,created:Date.now()}));}
function addNote(){editor("New study note",`<label>Title</label><input name="title" required placeholder="Passage or topic"><label>Your notes</label><textarea name="body" rows="5" placeholder="What are you learning?"></textarea>`,async v=>put("notes",{...v,created:Date.now()}));}
function addPrayer(){editor("New prayer request",`<label>Prayer request</label><input name="title" required placeholder="Who or what are you praying for?"><label>Details (optional)</label><textarea name="details" rows="3"></textarea>`,async v=>put("prayers",{...v,answered:false,created:Date.now()}));}
function addHealth(){editor("Log a health entry",`<label>Entry type</label><select name="kind"><option>Workout</option><option>Walk</option><option>Sleep</option><option>Weight</option><option>Other</option></select><label>Amount</label><input name="value" type="number" step="any" required placeholder="e.g. 30"><label>Unit</label><input name="unit" placeholder="minutes, hours, lbs…" required>`,async v=>put("health",{...v,value:Number(v.value),date:todayKey(),created:Date.now()}));}
$("#addHabitBtn").onclick=addHabit;$("#addTaskBtn").onclick=()=>addTask();$("#addNoteBtn").onclick=addNote;$("#addPrayerBtn").onclick=addPrayer;$("#addHealthBtn").onclick=addHealth;
async function toggleHabit(id){const h=(await all("habits")).find(x=>x.id===id);if(!h)return;h.doneDates??=[];const key=todayKey();h.doneDates=h.doneDates.includes(key)?h.doneDates.filter(x=>x!==key):[...h.doneDates,key];await put("habits",h);render();}
async function toggleTask(id){const t=(await all("tasks")).find(x=>x.id===id);t.done=!t.done;await put("tasks",t);render();}
async function reschedule(id){const t=(await all("tasks")).find(x=>x.id===id);if(!t)return;pendingTaskId=id;$("#reschedulePrompt").textContent=`“${t.title}” is unfinished. Would you like to move it?`;$("#rescheduleDialog").showModal();}
$("#moveTomorrow").onclick=async()=>{const t=(await all("tasks")).find(x=>x.id===pendingTaskId);if(t){const d=new Date(t.date+"T12:00:00");d.setDate(d.getDate()+1);t.date=`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;await put("tasks",t);render();}};
$("#chooseDate").onclick=async()=>{const t=(await all("tasks")).find(x=>x.id===pendingTaskId);if(!t)return;const v=prompt("Enter a new date (YYYY-MM-DD):",t.date);if(v&&/^\d{4}-\d{2}-\d{2}$/.test(v)){t.date=v;await put("tasks",t);render();}};
async function render(){
 const [habits,tasks,notes,prayers,health]=await Promise.all(["habits","tasks","notes","prayers","health"].map(all));
 const key=todayKey();$("#todayDate").textContent=new Date().toLocaleDateString(undefined,{month:"short",day:"numeric"});$("#fullDate").textContent=new Date().toLocaleDateString(undefined,{weekday:"long",month:"long",day:"numeric",year:"numeric"});
 $("#habitList").innerHTML=habits.length?habits.filter(h=>h.active!==false).map(h=>`<div class="item"><button class="check ${(h.doneDates||[]).includes(key)?"done":""}" data-habit="${h.id}">${(h.doneDates||[]).includes(key)?"✓":""}</button><div class="item-main"><div class="item-title">${esc(h.title)}</div><div class="item-sub">${esc(h.category||"Personal")}</div></div><button class="tiny-btn danger" data-delete="habits:${h.id}">Delete</button></div>`).join(""):empty("Add the small habits that help you feel grounded.");
 const todays=tasks.filter(t=>t.date===key);$("#taskList").innerHTML=todays.length?todays.map(t=>`<div class="item"><button class="check ${t.done?"done":""}" data-task="${t.id}">${t.done?"✓":""}</button><div class="item-main"><div class="item-title" style="${t.done?"text-decoration:line-through;color:#929990":""}">${esc(t.title)}</div></div>${t.done?"":`<button class="tiny-btn" data-reschedule="${t.id}">Reschedule</button>`}<button class="tiny-btn danger" data-delete="tasks:${t.id}">×</button></div>`).join(""):empty("Nothing scheduled today. Add a task when you need to remember something.");
 const start=new Date();start.setDate(start.getDate()-((start.getDay()+6)%7));$("#weekList").innerHTML=Array.from({length:7},(_,i)=>{const d=new Date(start);d.setDate(start.getDate()+i);const dk=`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;const dayTasks=tasks.filter(t=>t.date===dk);return `<div class="week-day"><h3>${dateLabel(dk)}</h3>${dayTasks.length?dayTasks.map(t=>`<div class="item"><span class="item-title">${t.done?"✓ ":""}${esc(t.title)}</span></div>`).join(""):empty("No tasks scheduled")}</div>`}).join("");
 $("#notesList").innerHTML=notes.length?notes.sort((a,b)=>b.created-a.created).map(n=>`<div class="item"><div class="item-main"><div class="item-title">${esc(n.title)}</div><div class="item-sub">${esc(n.body)}</div></div><button class="tiny-btn danger" data-delete="notes:${n.id}">×</button></div>`).join(""):empty("Your Bible study notes will appear here.");
 $("#prayerList").innerHTML=prayers.length?prayers.sort((a,b)=>b.created-a.created).map(p=>`<div class="item"><div class="item-main"><div class="item-title">${esc(p.title)}</div><div class="item-sub">${esc(p.details||"")}${p.answered?" · Answered prayer":""}</div></div><button class="tiny-btn" data-answer="${p.id}">${p.answered?"Undo":"Answered"}</button><button class="tiny-btn danger" data-delete="prayers:${p.id}">×</button></div>`).join(""):empty("Add a prayer request or something you're thankful for.");
 const count=Number(await metaGet("water:"+key)||0);$("#waterCount").textContent=count+" glasses";$("#waterVisual").textContent=Array.from({length:Math.min(8,count)},()=>"●").join(" ")+" "+Array.from({length:Math.max(0,8-Math.min(8,count))},()=>"○").join(" ");
 $("#healthList").innerHTML=health.length?health.sort((a,b)=>b.created-a.created).map(h=>`<div class="item"><div class="item-main"><div class="item-title">${esc(h.kind)}</div><div class="item-sub">${esc(h.date||"")}</div></div><strong>${esc(h.value)} ${esc(h.unit)}</strong><button class="tiny-btn danger" data-delete="health:${h.id}">×</button></div>`).join(""):empty("Your manual health entries will appear here.");
 const completed=habits.filter(h=>(h.doneDates||[]).includes(key)).length;$("#reviewStats").innerHTML=`<div class="stat"><strong>${completed}/${habits.length}</strong><span>Habits completed today</span></div><div class="stat"><strong>${tasks.filter(t=>!t.done).length}</strong><span>Open tasks overall</span></div>`;
 $("#reflection").value=await metaGet("reflection")||"";
}
document.addEventListener("click",async e=>{const b=e.target.closest("button");if(!b)return;if(b.dataset.habit)await toggleHabit(Number(b.dataset.habit));if(b.dataset.task)await toggleTask(Number(b.dataset.task));if(b.dataset.reschedule)await reschedule(Number(b.dataset.reschedule));if(b.dataset.delete){const [s,id]=b.dataset.delete.split(":");if(confirm("Delete this item?")){await del(s,id);render();}}if(b.dataset.answer){const p=(await all("prayers")).find(x=>x.id===Number(b.dataset.answer));p.answered=!p.answered;await put("prayers",p);render();}});
$("#waterPlus").onclick=async()=>{const k="water:"+todayKey();await metaSet(k,Number(await metaGet(k)||0)+1);render();};$("#waterMinus").onclick=async()=>{const k="water:"+todayKey();await metaSet(k,Math.max(0,Number(await metaGet(k)||0)-1));render();};
$("#saveReflection").onclick=async()=>{await metaSet("reflection",$("#reflection").value);$("#reflectionSaved").textContent="Reflection saved on this device.";};
$("#todayDate").textContent=new Date().toLocaleDateString(undefined,{month:"short",day:"numeric"});
(async()=>{try{db=await openDB();await render();if("serviceWorker"in navigator)navigator.serviceWorker.register("./sw.js").catch(()=>{});}catch(err){$("#storageStatus").textContent="Storage unavailable";alert("This browser could not open local storage. Please use Safari or a modern browser.");}})();
