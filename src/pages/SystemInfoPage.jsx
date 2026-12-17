import React, { useState, useEffect } from 'react';
import {
  Box,
  Card,
  CardContent,
  CircularProgress,
  Typography,
  Grid,
  Alert,
  Stack,
  LinearProgress,
  Divider,
  Checkbox,
  FormControlLabel,
  TextField,
  Button,
  Snackbar,
} from '@mui/material';
import { useSystemStats, useRebootSchedule, useRebootScheduleMutation } from '../hooks/useApi';

function LabeledLinearProgress({ label, value, total, unit, percent }) {
  return (
    <Box sx={{ mb: 2 }}>
      <Stack
        direction="row"
        spacing={2}
        sx={{
          justifyContent: "space-between",
          alignItems: "center"
        }}>
        <Typography
          variant="body2"
          sx={{
            color: "text.secondary",
            minWidth: '80px'
          }}>
          {label}
        </Typography>
        <LinearProgress
          variant="determinate"
          value={percent}
          sx={{ flexGrow: 1, height: 10, borderRadius: 5 }}
        />
        <Typography variant="body1" sx={{ minWidth: '120px', textAlign: 'right', fontWeight: 'bold' }}>
          {total ? `${value} / ${total} ${unit}` : `${value} ${unit}`}
        </Typography>
      </Stack>
      <Typography
        variant="caption"
        sx={{
          color: "text.secondary",
          pl: '80px'
        }}>
        ({percent.toFixed(1)}%)
      </Typography>
    </Box>
  );
}

function InfoRow({ label, value, unit }) {
  return (
    <Stack
      direction="row"
      sx={{
        justifyContent: "space-between",
        alignItems: "center",
        mb: 1
      }}>
      <Typography variant="body2" sx={{
        color: "text.secondary"
      }}>{label}</Typography>
      <Typography variant="body1" sx={{
        fontWeight: "bold"
      }}>{value} {unit}</Typography>
    </Stack>
  );
}

function RebootScheduleSection() {
  const { data, isLoading } = useRebootSchedule();
  const mutation = useRebootScheduleMutation();
  const [enabled, setEnabled] = useState(false);
  const [hour, setHour] = useState(4);
  const [minute, setMinute] = useState(0);
  const [snackOpen, setSnackOpen] = useState(false);

  useEffect(() => {
    if (data) {
      setEnabled(data.enabled);
      setHour(data.hour);
      setMinute(data.minute);
    }
  }, [data]);

  const handleSave = () => {
    mutation.mutate({ enabled, hour, minute }, {
      onSuccess: () => setSnackOpen(true),
    });
  };

  if (isLoading) return <CircularProgress size={20} />;

  return (
    <>
      <Typography variant="h6" gutterBottom>예약 재부팅</Typography>
      <Stack
        direction="row"
        spacing={2}
        sx={{
          alignItems: "center",
          flexWrap: "wrap"
        }}>
        <FormControlLabel
          control={<Checkbox checked={enabled} onChange={(e) => setEnabled(e.target.checked)} />}
          label="활성화"
        />
        <Stack direction="row" spacing={1} sx={{
          alignItems: "center"
        }}>
          <Typography variant="body2" color={enabled ? 'text.primary' : 'text.disabled'}>매일</Typography>
          <TextField
            type="number"
            label="시"
            value={hour}
            onChange={(e) => setHour(Math.min(23, Math.max(0, Number(e.target.value))))}
            size="small"
            disabled={!enabled}
            sx={{ width: 70 }}
            slotProps={{
              htmlInput: { min: 0, max: 23 }
            }}
          />
          <Typography variant="body2" color={enabled ? 'text.primary' : 'text.disabled'}>:</Typography>
          <TextField
            type="number"
            label="분"
            value={minute}
            onChange={(e) => setMinute(Math.min(59, Math.max(0, Number(e.target.value))))}
            size="small"
            disabled={!enabled}
            sx={{ width: 70 }}
            slotProps={{
              htmlInput: { min: 0, max: 59, step: 5 }
            }}
          />
        </Stack>
        <Button
          variant="contained"
          size="small"
          onClick={handleSave}
          disabled={mutation.isPending}
        >
          저장
        </Button>
      </Stack>
      <Snackbar
        open={snackOpen}
        autoHideDuration={2500}
        onClose={() => setSnackOpen(false)}
        message="저장되었습니다"
        anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
      />
    </>
  );
}

export default function SystemInfoPage() {
  const { data, isLoading, isError, error, isFetching } = useSystemStats();

  return (
    <Box>
      <Stack
        direction="row"
        sx={{
          justifyContent: "space-between",
          alignItems: "center",
          mb: 2
        }}>
        <Typography variant="h4">시스템 모니터링 (Pi 5)</Typography>
        {isFetching && !isLoading && <CircularProgress size={24} />}
      </Stack>

      <Grid container sx={{
        justifyContent: "center"
      }}>
        <Grid
          size={{
            xs: 12,
            md: 10,
            lg: 8
          }}>
          {isLoading && (
            <Box sx={{ display: 'flex', justifyContent: 'center', p: 5 }}>
              <CircularProgress size={60} />
            </Box>
          )}
          {isError && <Alert severity="error">오류: {error.message}</Alert>}
          {data && (
            <Card>
              <CardContent>
                {/* CPU */}
                <Typography variant="h6" gutterBottom>CPU</Typography>
                <LabeledLinearProgress label="사용률" value={data.cpu_usage} unit="%" percent={data.cpu_usage} />
                <InfoRow label="온도" value={data.cpu_temp} unit="C" />

                <Divider sx={{ my: 3 }} />

                {/* RAM */}
                <Typography variant="h6" gutterBottom>RAM</Typography>
                <LabeledLinearProgress label="사용량" value={data.ram_used_mb} total={data.ram_total_mb} unit="MB" percent={data.ram_percent} />

                <Divider sx={{ my: 3 }} />

                {/* Storage & Network */}
                <Grid container spacing={3}>
                  <Grid
                    size={{
                      xs: 12,
                      sm: 6
                    }}>
                    <Typography variant="h6" gutterBottom>Storage (nvme)</Typography>
                    <LabeledLinearProgress label="사용량" value={data.disk_used_gb} total={data.disk_total_gb} unit="GB" percent={data.disk_percent} />
                    <InfoRow label="온도" value={data.ssd_temp} unit="" />
                    <InfoRow label="Disk Read" value={data.disk_read_mb} unit="MB/s" />
                    <InfoRow label="Disk Write" value={data.disk_write_mb} unit="MB/s" />
                  </Grid>
                  <Grid
                    size={{
                      xs: 12,
                      sm: 6
                    }}>
                    <Typography variant="h6" gutterBottom>Network (eth0)</Typography>
                    <InfoRow label="Download" value={data.net_download_mb} unit="MB/s" />
                    <InfoRow label="Upload" value={data.net_upload_mb} unit="MB/s" />
                  </Grid>
                </Grid>

                <Divider sx={{ my: 3 }} />

                {/* 예약 재부팅 */}
                <RebootScheduleSection />
              </CardContent>
            </Card>
          )}
        </Grid>
      </Grid>
    </Box>
  );
}
