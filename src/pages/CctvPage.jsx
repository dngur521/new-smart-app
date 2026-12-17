import React, { useRef, useEffect, useState, useCallback } from 'react';
import {
  Box,
  CircularProgress,
  FormControl,
  Grid,
  IconButton,
  InputLabel,
  MenuItem,
  Paper,
  Select,
  Tooltip,
  Typography,
} from '@mui/material';
import ArrowUpwardIcon from '@mui/icons-material/ArrowUpward';
import ArrowDownwardIcon from '@mui/icons-material/ArrowDownward';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import ArrowForwardIcon from '@mui/icons-material/ArrowForward';
import FlashlightOnIcon from '@mui/icons-material/FlashlightOn';
import FlashlightOffIcon from '@mui/icons-material/FlashlightOff';
import VolumeUpIcon from '@mui/icons-material/VolumeUp';
import VolumeOffIcon from '@mui/icons-material/VolumeOff';
import { useCctvConfig, useUpdateCctvConfig, useServoPTZ, useTorchControl } from '../hooks/useApi';

const CCTV_STREAM_URL = import.meta.env.VITE_CCTV_STREAM_URL || '/cctv-stream/';
const RTC_OFFER_URL = import.meta.env.VITE_RTC_OFFER_URL || '/rtc-offer';
const ICE_GATHER_TIMEOUT_MS = 1000;

export default function CctvPage() {
  const imgRef = useRef(null);
  const audioRef = useRef(null);
  const pcRef = useRef(null);
  const [isRestarting, setIsRestarting] = useState(false);
  const [torchOn, setTorchOn] = useState(false);
  const [audioOn, setAudioOn] = useState(false);
  const [audioConnecting, setAudioConnecting] = useState(false);

  const { data: cctvConfig } = useCctvConfig();
  const { mutate: updateConfig } = useUpdateCctvConfig();
  const { mutate: moveServo } = useServoPTZ();
  const { mutate: controlTorch, isPending: isTorchPending } = useTorchControl();
  const ptzInterval = useRef(null);

  const startMove = useCallback((direction) => {
    moveServo(direction);
    ptzInterval.current = setInterval(() => moveServo(direction), 200);
  }, [moveServo]);

  const stopMove = useCallback(() => {
    clearInterval(ptzInterval.current);
    ptzInterval.current = null;
  }, []);

  useEffect(() => () => clearInterval(ptzInterval.current), []);

  useEffect(() => {
    const img = imgRef.current;
    return () => {
      if (img) img.src = 'data:,';
    };
  }, []);

  useEffect(() => {
    return () => {
      if (pcRef.current) pcRef.current.close();
    };
  }, []);

  const stopAudio = () => {
    if (pcRef.current) {
      pcRef.current.close();
      pcRef.current = null;
    }
    if (audioRef.current) {
      audioRef.current.srcObject = null;
    }
    setAudioOn(false);
  };

  const toggleAudio = async () => {
    if (audioOn) {
      stopAudio();
      return;
    }
    setAudioConnecting(true);
    try {
      const pc = new RTCPeerConnection({
        iceServers: [{ urls: 'stun:stun.l.google.com:19302' }],
      });
      pcRef.current = pc;

      pc.ontrack = (e) => {
        console.log('ontrack fired, streams:', e.streams.length, 'track:', e.track.kind);
        const stream = e.streams[0] ?? new MediaStream([e.track]);
        if (audioRef.current) {
          audioRef.current.srcObject = stream;
          audioRef.current.play().catch((err) => console.warn('play() blocked:', err));
        }
      };

      pc.oniceconnectionstatechange = () => console.log('ICE:', pc.iceConnectionState);
      pc.onconnectionstatechange = () => {
        console.log('conn:', pc.connectionState);
        if (pc.connectionState === 'failed' || pc.connectionState === 'disconnected') {
          stopAudio();
        }
      };

      const offer = await pc.createOffer({ offerToReceiveAudio: true });
      await pc.setLocalDescription(offer);

      // 서버(aiortc)는 trickle ICE를 받지 않아 후보를 모아서 보내야 한다.
      // 다만 응답 없는 인터페이스(Tailscale 등)의 STUN을 끝까지 기다리면 수십 초가 걸리므로 최대 ICE_GATHER_TIMEOUT_MS만 기다린다.
      await new Promise((resolve) => {
        if (pc.iceGatheringState === 'complete') { resolve(); return; }
        const timer = setTimeout(resolve, ICE_GATHER_TIMEOUT_MS);
        pc.onicegatheringstatechange = () => {
          if (pc.iceGatheringState === 'complete') { clearTimeout(timer); resolve(); }
        };
      });

      const res = await fetch(RTC_OFFER_URL, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sdp: pc.localDescription.sdp, type: pc.localDescription.type }),
      });
      const answer = await res.json();
      await pc.setRemoteDescription(answer);
      setAudioOn(true);
    } catch {
      stopAudio();
    } finally {
      setAudioConnecting(false);
    }
  };

  const forceReconnect = () => {
    const img = imgRef.current;
    if (!img) return;
    img.src = 'data:,';
    setTimeout(() => {
      if (imgRef.current) {
        imgRef.current.src = `${CCTV_STREAM_URL}?_=${Date.now()}`;
      }
    }, 500);
  };

  const handleResolutionChange = (e) => {
    setIsRestarting(true);
    updateConfig(
      { resolution: e.target.value, fps: 30 },
      {
        onSuccess: () => {
          setTimeout(() => {
            setIsRestarting(false);
            forceReconnect();
          }, 2000);
        },
        onError: () => setIsRestarting(false),
      }
    );
  };

  return (
    <Box>
      <Typography variant="h4" gutterBottom>CCTV 실시간 스트리밍</Typography>

      <Grid container sx={{
        justifyContent: "center"
      }}>
        <Grid
          size={{
            xs: 12,
            md: 10,
            lg: 8
          }}>
          <Paper sx={{ p: 1, overflow: 'hidden', position: 'relative' }}>
            {isRestarting && (
              <Box sx={{
                position: 'absolute', inset: 0, zIndex: 1,
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                bgcolor: 'rgba(0,0,0,0.5)', borderRadius: '8px',
              }}>
                <CircularProgress sx={{ color: 'white' }} />
              </Box>
            )}
            <img
              ref={imgRef}
              src={CCTV_STREAM_URL}
              alt="CCTV Live Stream"
              style={{ width: '100%', height: 'auto', display: 'block', borderRadius: '8px' }}
            />
          </Paper>

          {/* 하단 컨트롤 */}
          <audio ref={audioRef} />
          <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mt: 2 }}>
            {/* 좌측: 플래시 + 오디오 토글 */}
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                <Tooltip title={torchOn ? '플래시 끄기' : '플래시 켜기'}>
                  <span>
                    <IconButton
                      onClick={() => {
                        const next = torchOn ? 'off' : 'on';
                        controlTorch(next, { onSuccess: () => setTorchOn(!torchOn) });
                      }}
                      disabled={isTorchPending}
                      sx={{
                        border: 1,
                        borderColor: torchOn ? 'warning.main' : 'divider',
                        color: torchOn ? 'warning.main' : 'text.secondary',
                      }}
                    >
                      {torchOn ? <FlashlightOnIcon /> : <FlashlightOffIcon />}
                    </IconButton>
                  </span>
                </Tooltip>
                <Typography variant="body2" sx={{
                  color: "text.secondary"
                }}>S20 플래시</Typography>
              </Box>

              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                <Tooltip title={audioOn ? '소리 끄기' : '소리 켜기'}>
                  <span>
                    <IconButton
                      onClick={toggleAudio}
                      disabled={audioConnecting}
                      sx={{
                        border: 1,
                        borderColor: audioOn ? 'primary.main' : 'divider',
                        color: audioOn ? 'primary.main' : 'text.secondary',
                      }}
                    >
                      {audioConnecting ? <CircularProgress size={20} /> : audioOn ? <VolumeUpIcon /> : <VolumeOffIcon />}
                    </IconButton>
                  </span>
                </Tooltip>
                <Typography variant="body2" sx={{
                  color: "text.secondary"
                }}>C270 오디오</Typography>
              </Box>
            </Box>

            {/* 가운데: 해상도 */}
            {cctvConfig && (
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                <FormControl size="small" sx={{ minWidth: 150 }}>
                  <InputLabel>해상도</InputLabel>
                  <Select
                    value={cctvConfig.current.resolution}
                    label="해상도"
                    onChange={handleResolutionChange}
                    disabled={isRestarting}
                  >
                    {cctvConfig.supported.map(({ resolution }) => (
                      <MenuItem key={resolution} value={resolution}>{resolution}</MenuItem>
                    ))}
                  </Select>
                </FormControl>
                {isRestarting && <CircularProgress size={16} />}
              </Box>
            )}

            {/* 우측: PTZ D-패드 */}
            <Box sx={{
              display: 'grid',
              gridTemplateColumns: 'repeat(3, 48px)',
              gridTemplateRows: 'repeat(3, 48px)',
              gap: 0.5,
            }}>
              {[
                { direction: 'up',    icon: <ArrowUpwardIcon />,    col: 2, row: 1 },
                { direction: 'left',  icon: <ArrowBackIcon />,      col: 1, row: 2 },
                { direction: 'right', icon: <ArrowForwardIcon />,   col: 3, row: 2 },
                { direction: 'down',  icon: <ArrowDownwardIcon />,  col: 2, row: 3 },
              ].map(({ direction, icon, col, row }) => (
                <Box key={direction} sx={{ gridColumn: col, gridRow: row }}>
                  <IconButton
                    variant="contained"
                    size="medium"
                    sx={{ width: 48, height: 48, border: 1, borderColor: 'divider' }}
                    onMouseDown={() => startMove(direction)}
                    onMouseUp={stopMove}
                    onMouseLeave={stopMove}
                    onTouchStart={(e) => { e.preventDefault(); startMove(direction); }}
                    onTouchEnd={stopMove}
                  >
                    {icon}
                  </IconButton>
                </Box>
              ))}
            </Box>
          </Box>
        </Grid>
      </Grid>
    </Box>
  );
}
