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
import { useCctvConfig, useUpdateCctvConfig, useServoPTZ, useTorchControl } from '../hooks/useApi';

const CCTV_STREAM_URL = import.meta.env.VITE_CCTV_STREAM_URL || '/cctv-stream/';

export default function CctvPage() {
  const imgRef = useRef(null);
  const [isRestarting, setIsRestarting] = useState(false);
  const [torchOn, setTorchOn] = useState(false);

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

      <Grid container justifyContent="center">
        <Grid item xs={12} md={10} lg={8}>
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
          <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mt: 2 }}>
            {/* 플래시 + 해상도 */}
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
                <Typography variant="body2" color="text.secondary">S20 플래시</Typography>
              </Box>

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
            </Box>

            {/* PTZ D-패드 */}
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
