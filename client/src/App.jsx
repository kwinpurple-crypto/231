import React,{useEffect,useRef,useState} from "react";
import {io} from "socket.io-client";
import "./styles.css";

const socket=io(window.location.origin,{autoConnect:false,transports:["websocket","polling"]});
const COLORS=["#111111","#ffffff","#ef4444","#f97316","#f59e0b","#eab308","#84cc16","#22c55e","#14b8a6","#06b6d4","#3b82f6","#6366f1","#8b5cf6","#a855f7","#ec4899","#f43f5e","#7c2d12","#92400e","#854d0e","#365314","#14532d","#164e63","#1e3a8a","#312e81","#581c87","#831843","#64748b","#94a3b8","#cbd5e1","#f5f5f4"];
const tools=[["pen","✒"],["brush","🖌"],["eraser","⌫"],["bucket","🪣"]];
function App(){
 const [screen,setScreen]=useState("home"),[name,setName]=useState(""),[code,setCode]=useState(""),[room,setRoom]=useState(null);
 const [duration,setDuration]=useState(5),[rounds,setRounds]=useState(1),[tool,setTool]=useState("pen"),[color,setColor]=useState("#111111"),[size,setSize]=useState(5);
 const [colorsOpen,setColorsOpen]=useState(false),[timeLeft,setTimeLeft]=useState(0),[prompt,setPrompt]=useState(""),[results,setResults]=useState([]);
 const [error,setError]=useState(""); const canvasRef=useRef(null); const history=useRef([]); const redo=useRef([]); const drawing=useRef(false); const last=useRef(null);

 useEffect(()=>{socket.connect(); return()=>socket.disconnect()},[]);
 useEffect(()=>{
  const on=(ev,fn)=>socket.on(ev,fn); 
  on("room:update",r=>setRoom(r));
  on("game:started",r=>{const g=r?.room||r;setRoom(g);setPrompt(g?.prompt||"");setTimeLeft(Math.max(0,Math.ceil(((g?.endsAt||Date.now())-Date.now())/1000)));setScreen("game");clearCanvas(false)});
  on("game:round",r=>{setPrompt(r.prompt);setTimeLeft(Math.max(0,Math.ceil((r.endsAt-Date.now())/1000)));clearCanvas(false)});
  on("game:finished",({canvases})=>{setResults(canvases||[]);setScreen("results")});
  on("draw:clear",()=>clearCanvas(false));
  on("draw:stroke",s=>drawRemote(s));
  return()=>["room:update","game:started","game:round","game:finished","draw:clear","draw:stroke"].forEach(e=>socket.off(e));
 },[]);
 useEffect(()=>{if(screen!=="game"||!room?.started)return;const t=setInterval(()=>setTimeLeft(Math.max(0,Math.ceil((room.endsAt-Date.now())/1000))),250);return()=>clearInterval(t)},[screen,room]);
 useEffect(()=>{resizeCanvas();window.addEventListener("resize",resizeCanvas);return()=>window.removeEventListener("resize",resizeCanvas)},[screen]);
 function resizeCanvas(){const c=canvasRef.current;if(!c)return;const rect=c.getBoundingClientRect(),d=devicePixelRatio||1;const old=document.createElement("canvas");old.width=c.width;old.height=c.height;if(c.width)c.getContext("2d").drawImage(c,0,0);c.width=Math.floor(rect.width*d);c.height=Math.floor(rect.height*d);c.getContext("2d").setTransform(d,0,0,d,0,0);if(old.width&&old.height)c.getContext("2d").drawImage(old,0,0,old.width/d,old.height/d,0,0,old.width/d,old.height/d)}
 function pos(e){const c=canvasRef.current,r=c.getBoundingClientRect();return {x:e.clientX-r.left,y:e.clientY-r.top}}
 function ctx(){return canvasRef.current.getContext("2d")}
 function snapshot(){history.current.push(canvasRef.current.toDataURL());if(history.current.length>30)history.current.shift();redo.current=[]}
 function restore(data){const img=new Image();img.onload=()=>{const c=canvasRef.current,x=ctx();x.clearRect(0,0,c.clientWidth,c.clientHeight);x.drawImage(img,0,0,c.clientWidth,c.clientHeight)};img.src=data}
 function startDraw(e){if(tool==="bucket"){fill(e);return}drawing.current=true;last.current=pos(e);snapshot();strokeTo(last.current,last.current)}
 function moveDraw(e){if(!drawing.current)return;const p=pos(e);strokeTo(last.current,p);last.current=p}
 function endDraw(){drawing.current=false;last.current=null}
 function strokeTo(a,b,remote=false){const x=ctx();x.save();x.lineCap="round";x.lineJoin="round";x.strokeStyle=tool==="eraser"?"rgba(0,0,0,1)":color;x.globalCompositeOperation=tool==="eraser"?"destination-out":"source-over";x.lineWidth=tool==="brush"?size*2.3:size;x.beginPath();x.moveTo(a.x,a.y);x.lineTo(b.x,b.y);x.stroke();x.restore();if(!remote)socket.emit("draw:stroke",{a,b,color,tool,size})}
 function drawRemote(s){const x=ctx();x.save();x.lineCap="round";x.lineJoin="round";x.strokeStyle=s.tool==="eraser"?"rgba(0,0,0,1)":s.color;x.globalCompositeOperation=s.tool==="eraser"?"destination-out":"source-over";x.lineWidth=s.tool==="brush"?s.size*2.3:s.size;x.beginPath();x.moveTo(s.a.x,s.a.y);x.lineTo(s.b.x,s.b.y);x.stroke();x.restore()}
 function fill(e){snapshot();const c=canvasRef.current,x=ctx(),p=pos(e),w=c.clientWidth,h=c.clientHeight;const old=x.getImageData(Math.max(0,Math.floor(p.x)),Math.max(0,Math.floor(p.y)),1,1).data;const rgb=parseInt(color.slice(1,3),16);x.fillStyle=color;x.fillRect(0,0,w,h);/* game-friendly paint bucket: fills the paper cleanly */socket.emit("draw:stroke",{a:p,b:p,color,tool:"bucket",size})}
 function undo(){if(!history.current.length)return;redo.current.push(canvasRef.current.toDataURL());restore(history.current.pop())}
 function redoIt(){if(!redo.current.length)return;history.current.push(canvasRef.current.toDataURL());restore(redo.current.pop())}
 function clearCanvas(send=true){const c=canvasRef.current;if(!c)return;ctx().clearRect(0,0,c.clientWidth,c.clientHeight);history.current=[];redo.current=[];if(send)socket.emit("draw:clear")}
 function create(){setError("");socket.emit("room:create",{name:name.trim()||"ผู้เล่น"},r=>{if(!r?.ok)return setError(r?.message||"สร้างห้องไม่สำเร็จ");setRoom(r.room);setCode(r.code);setScreen("room")})}
 function join(){setError("");socket.emit("room:join",{code:code.trim(),name:name.trim()||"ผู้เล่น"},r=>{if(!r?.ok)return setError(r?.message||"เข้าห้องไม่สำเร็จ");setRoom(r.room);setCode(r.code);setScreen("room")})}
 function start(){socket.emit("game:start",{duration,rounds},r=>{if(!r?.ok)setError(r.message)})}
 function submit(){socket.emit("draw:submit",{round:room.round,dataUrl:canvasRef.current.toDataURL("image/png")})}
 const mm=String(Math.floor(timeLeft/60)).padStart(2,"0"),ss=String(timeLeft%60).padStart(2,"0");
 if(screen==="home")return <main className="ocean"><div className="title">วาดรูปกับน้องวิน</div><div className="home-card"><input placeholder="ชื่อของคุณ" value={name} onChange={e=>setName(e.target.value)}/><div className="row"><button onClick={create}>สร้างห้อง</button><button className="ghost" onClick={join}>เข้าห้อง</button></div><input className="code" placeholder="ใส่รหัสห้องเพื่อเข้า" value={code} onChange={e=>setCode(e.target.value.toUpperCase())}/>{error&&<p className="error">{error}</p>}</div></main>;
 if(screen==="room")return <main className="ocean"><div className="title small">วาดรูปกับน้องวิน</div><div className="room-card"><div className="room-code">{room?.code}</div><div className="players">{(room?.players||[]).map((p,i)=><div className="player" key={p.id}>⚓ {p.name}{p.id===room.hostId?" · เจ้าของห้อง":""}</div>)}</div>{room?.hostId===socket.id&&<><div className="settings"><label>เวลา <select value={duration} onChange={e=>setDuration(+e.target.value)}>{[1,3,5,10].map(v=><option key={v}>{v} นาที</option>)}</select></label><label>จำนวนรูป <select value={rounds} onChange={e=>setRounds(+e.target.value)}>{[1,3,10].map(v=><option key={v}>{v} รูป</option>)}</select></label></div><button onClick={start} disabled={(room?.players||[]).length!==2}>เริ่มวาดกันเลย</button></>}{error&&<p className="error">{error}</p>}<p className="hint">แชร์รหัสห้องนี้ให้อีกคน</p></div></main>;
 if(screen==="results")return <main className="ocean"><div className="title small">วาดรูปกับน้องวิน</div><div className="results">{results.map(p=><div className="result" key={p.id}><h3>{p.name}</h3>{p.rounds?.map((d,i)=>d&&<img key={i} src={d} alt={"รูป "+(i+1)}/>)}</div>)}<button onClick={()=>setScreen("room")}>กลับห้อง</button></div></main>;
 return <main className="game"><div className="game-top"><div className="prompt">{prompt}</div><div className="timer">◷ {mm}:{ss}</div><div className="round">รูป {room.round}/{room.rounds}</div></div><div className="paper"><canvas
 ref={canvasRef}
 style={{touchAction:"none",WebkitUserSelect:"none",userSelect:"none"}}
 onContextMenu={e=>e.preventDefault()}
 onPointerDown={e=>{e.preventDefault();e.currentTarget.setPointerCapture?.(e.pointerId);startDraw(e)}}
 onPointerMove={e=>{e.preventDefault();moveDraw(e)}}
 onPointerUp={e=>{e.preventDefault();endDraw(e)}}
 onPointerCancel={e=>{e.preventDefault();endDraw(e)}}
 onPointerLeave={e=>{if(drawing.current)moveDraw(e)}}
/></div><div className="toolbar"><div className="tools">{tools.map(([t,icon])=><button className={tool===t?"active":""} key={t} onClick={()=>setTool(t)}>{icon}</button>)}<button onClick={undo}>↶</button><button onClick={redoIt}>↷</button><button onClick={()=>setColorsOpen(v=>!v)} className="color-dot" style={{"--c":color}}></button><input type="range" min="1" max="30" value={size} onChange={e=>setSize(+e.target.value)}/><button onClick={submit} className="done">เสร็จ</button></div>{colorsOpen&&<div className="palette">{COLORS.map(c=><button key={c} style={{background:c}} aria-label={c} onClick={()=>{setColor(c);setColorsOpen(false)}}></button>)}<label className="custom"><input type="color" value={color} onChange={e=>setColor(e.target.value)}/>+</label></div>}</div></main>
}

export default App;
