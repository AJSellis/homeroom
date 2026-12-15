'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';

type Peer = { id: string; name: string; joinedAt: string };
type Tile = { id: string; name: string; stream: MediaStream | null };

const waitIce = (pc: RTCPeerConnection) =>
  new Promise<void>((res) => {
    if (pc.iceGatheringState === 'complete') return res();
    const t = setTimeout(res, 2500);
    pc.addEventListener('icegatheringstatechange', () => {
      if (pc.iceGatheringState === 'complete') {
        clearTimeout(t);
        res();
      }
    });
  });

function VideoTile({ stream, name, muted, mirror }: { stream: MediaStream | null; name: string; muted?: boolean; mirror?: boolean }) {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    if (ref.current && ref.current.srcObject !== stream) ref.current.srcObject = stream;
  }, [stream]);
  return (
    <div className="vtile">
      {stream ? <video ref={ref} autoPlay playsInline muted={muted} style={mirror ? { transform: 'scaleX(-1)' } : undefined} /> : <div className="vwait">Connecting…</div>}
      <span>{name}</span>
    </div>
  );
}

export function VideoRoom({ roomId, myName, back }: { roomId: string; myName: string; back: string }) {
  const router = useRouter();
  const [tiles, setTiles] = useState<Tile[]>([]);
  const [local, setLocal] = useState<MediaStream | null>(null);
  const [mic, setMic] = useState(true);
  const [cam, setCam] = useState(true);
  const [sharing, setSharing] = useState(false);
  const [status, setStatus] = useState('Starting your camera…');
  const st = useRef({
    peerId: '',
    joinedAt: 0,
    ice: [] as RTCIceServer[],
    pcs: new Map<string, RTCPeerConnection>(),
    names: new Map<string, string>(),
    stream: null as MediaStream | null,
    screen: null as MediaStream | null,
    alive: true,
  });

  useEffect(() => {
    const s = st.current;
    s.alive = true;
    const api = (body: object) =>
      fetch(`/api/room/${roomId}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ peerId: s.peerId, ...body }) }).then((r) => r.json());

    const upsertTile = (id: string, stream: MediaStream | null) =>
      setTiles((t) => {
        const name = s.names.get(id) || 'Classmate';
        const i = t.findIndex((x) => x.id === id);
        if (i < 0) return [...t, { id, name, stream }];
        const c = [...t];
        c[i] = { id, name, stream: stream ?? c[i].stream };
        return c;
      });

    const drop = (id: string) => {
      s.pcs.get(id)?.close();
      s.pcs.delete(id);
      setTiles((t) => t.filter((x) => x.id !== id));
    };

    const makePc = (id: string) => {
      s.pcs.get(id)?.close();
      const pc = new RTCPeerConnection({ iceServers: s.ice });
      const out = s.screen ? new MediaStream([...(s.stream?.getAudioTracks() ?? []), ...s.screen.getVideoTracks()]) : s.stream;
      if (out) for (const tr of out.getTracks()) pc.addTrack(tr, out);
      else {
        pc.addTransceiver('audio', { direction: 'recvonly' });
        pc.addTransceiver('video', { direction: 'recvonly' });
      }
      pc.ontrack = (e) => upsertTile(id, e.streams[0] ?? new MediaStream([e.track]));
      pc.onconnectionstatechange = () => {
        if (pc.connectionState === 'failed') drop(id);
      };
      s.pcs.set(id, pc);
      upsertTile(id, null);
      return pc;
    };

    const call = async (id: string) => {
      const pc = makePc(id);
      await pc.setLocalDescription(await pc.createOffer());
      await waitIce(pc);
      await api({ op: 'signal', to: id, kind: 'offer', data: pc.localDescription!.toJSON() });
    };

    const handle = async (sig: { from: string; kind: string; data: RTCSessionDescriptionInit }) => {
      if (sig.kind === 'offer') {
        const pc = makePc(sig.from);
        await pc.setRemoteDescription(sig.data);
        await pc.setLocalDescription(await pc.createAnswer());
        await waitIce(pc);
        await api({ op: 'signal', to: sig.from, kind: 'answer', data: pc.localDescription!.toJSON() });
      } else if (sig.kind === 'answer') {
        const pc = s.pcs.get(sig.from);
        if (pc && pc.signalingState === 'have-local-offer') await pc.setRemoteDescription(sig.data);
      } else if (sig.kind === 'bye') drop(sig.from);
    };

    let timer: ReturnType<typeof setTimeout>;
    const poll = async () => {
      if (!s.alive) return;
      try {
        const r = await api({ op: 'poll' });
        if (r.ended) {
          setStatus('This room has ended.');
          return;
        }
        if (r.gone) {
          setStatus('You were disconnected. Reload to rejoin.');
          return;
        }
        const peers: Peer[] = r.peers;
        for (const p of peers) s.names.set(p.id, p.name);
        for (const sig of r.signals) await handle(sig);
        const ids = new Set(peers.map((p) => p.id));
        for (const id of [...s.pcs.keys()]) if (!ids.has(id)) drop(id);
        // The newer arrival calls everyone already in the room.
        for (const p of peers) {
          const older = new Date(p.joinedAt).getTime() < s.joinedAt || (new Date(p.joinedAt).getTime() === s.joinedAt && p.id < s.peerId);
          if (older && !s.pcs.has(p.id)) await call(p.id);
        }
        setStatus(peers.length ? '' : 'Waiting for others to join…');
      } catch {
        setStatus('Reconnecting…');
      }
      timer = setTimeout(poll, 1200);
    };

    const start = async () => {
      let stream: MediaStream | null = null;
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { width: 640, height: 480 }, audio: true });
      } catch {
        try {
          stream = await navigator.mediaDevices.getUserMedia({ audio: true });
          setCam(false);
        } catch {
          setMic(false);
          setCam(false);
        }
      }
      if (!s.alive) return stream?.getTracks().forEach((t) => t.stop());
      s.stream = stream;
      setLocal(stream);
      setStatus('Joining…');
      const j = await fetch(`/api/room/${roomId}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ op: 'join' }) }).then((r) => r.json());
      if (j.error || j.ended) {
        setStatus(j.error || 'This room has ended.');
        return;
      }
      s.peerId = j.peerId;
      s.joinedAt = new Date(j.joinedAt).getTime();
      s.ice = j.iceServers;
      poll();
    };
    start();

    const leave = () => {
      if (!s.peerId) return;
      navigator.sendBeacon?.(`/api/room/${roomId}`, new Blob([JSON.stringify({ op: 'leave', peerId: s.peerId })], { type: 'application/json' }));
    };
    window.addEventListener('pagehide', leave);
    return () => {
      s.alive = false;
      clearTimeout(timer);
      window.removeEventListener('pagehide', leave);
      leave();
      for (const pc of s.pcs.values()) pc.close();
      s.pcs.clear();
      s.stream?.getTracks().forEach((t) => t.stop());
      s.screen?.getTracks().forEach((t) => t.stop());
    };
  }, [roomId]);

  const toggleMic = () => {
    const on = !mic;
    st.current.stream?.getAudioTracks().forEach((t) => (t.enabled = on));
    setMic(on);
  };
  const toggleCam = () => {
    const on = !cam;
    st.current.stream?.getVideoTracks().forEach((t) => (t.enabled = on));
    setCam(on);
  };
  const swapVideo = async (track: MediaStreamTrack | null) => {
    for (const pc of st.current.pcs.values())
      for (const sn of pc.getSenders()) if (sn.track?.kind === 'video' || (!sn.track && track)) await sn.replaceTrack(track).catch(() => {});
  };
  const share = async () => {
    const s = st.current;
    if (sharing) {
      s.screen?.getTracks().forEach((t) => t.stop());
      s.screen = null;
      await swapVideo(s.stream?.getVideoTracks()[0] ?? null);
      setLocal(s.stream);
      setSharing(false);
      return;
    }
    try {
      const scr = await navigator.mediaDevices.getDisplayMedia({ video: true });
      s.screen = scr;
      const tr = scr.getVideoTracks()[0];
      tr.onended = () => {
        if (s.screen) share();
      };
      await swapVideo(tr);
      setLocal(scr);
      setSharing(true);
    } catch {
      /* person cancelled */
    }
  };
  const hangUp = () => router.push(back);

  return (
    <div>
      <div className={`vgrid n${Math.min(tiles.length + 1, 9)}`}>
        <VideoTile stream={local} name={`${myName} (you)${sharing ? ' • sharing screen' : ''}`} muted mirror={!sharing} />
        {tiles.map((t) => (
          <VideoTile key={t.id} stream={t.stream} name={t.name} />
        ))}
      </div>
      {status ? <p className="sub" style={{ textAlign: 'center', margin: '12px 0 0' }}>{status}</p> : null}
      <div className="vbar">
        <button type="button" onClick={toggleMic} className={mic ? '' : 'off'} aria-pressed={!mic}>{mic ? 'Mute' : 'Unmute'}</button>
        <button type="button" onClick={toggleCam} className={cam ? '' : 'off'} aria-pressed={!cam}>{cam ? 'Camera off' : 'Camera on'}</button>
        <button type="button" onClick={share} className={sharing ? 'on' : ''}>{sharing ? 'Stop sharing' : 'Share screen'}</button>
        <button type="button" onClick={hangUp} className="leave">Leave</button>
      </div>
    </div>
  );
}
