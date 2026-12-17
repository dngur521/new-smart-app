import React, { useState } from 'react';
import {
  Box,
  Button,
  Paper,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TablePagination,
  Typography,
  CircularProgress,
  Alert,
  Chip,
  TextField,
} from '@mui/material';
import { DateTimePicker } from '@mui/x-date-pickers/DateTimePicker';
import { useAirHistory, useSeekPage } from '../hooks/useApi';
import { getCommandDescription } from '../utils/commandUtils';
import dayjs from 'dayjs';

export default function AirHistoryPage() {
  const [page, setPage] = useState(0); // MUI는 0-based, API는 1-based
  const [rowsPerPage, setRowsPerPage] = useState(10);
  const [goToInput, setGoToInput] = useState('');
  const [seekDate, setSeekDate] = useState(null);

  const { data, isLoading, isError, error } = useAirHistory(page + 1, rowsPerPage);
  const { mutate: seekPage, isPending: isSeekPending } = useSeekPage('/arduino/aircon-history/seek');

  const totalPages = Math.ceil((data?.total || 0) / rowsPerPage);

  const handleChangePage = (event, newPage) => {
    setPage(newPage);
  };

  const handleChangeRowsPerPage = (event) => {
    setRowsPerPage(parseInt(event.target.value, 10));
    setPage(0);
  };

  const handleGoToPage = (e) => {
    if (e.key !== 'Enter') return;
    const target = parseInt(goToInput, 10);
    if (!isNaN(target) && target >= 1 && target <= totalPages) {
      setPage(target - 1);
    }
    setGoToInput('');
  };

  const handleSeekPage = () => {
    if (!seekDate) return;
    seekPage(
      { timestamp: seekDate.toISOString(), limit: rowsPerPage },
      { onSuccess: (res) => setPage(res.page - 1) }
    );
  };

  return (
    <Box>
      <Typography variant="h4" gutterBottom>
        에어컨 제어 기록
      </Typography>
      <Paper sx={{ width: '100%', overflow: 'hidden' }}>
        {isLoading && (
          <Box sx={{ display: 'flex', justifyContent: 'center', p: 4 }}>
            <CircularProgress />
          </Box>
        )}
        {isError && <Alert severity="error">오류: {error.message}</Alert>}
        {data && (
          <>
            <TableContainer sx={{ maxHeight: 600 }}>
              <Table stickyHeader aria-label="aircon history table">
                <TableHead>
                  <TableRow>
                    <TableCell align="center" sx={{ fontWeight: 'bold' }}>#</TableCell>
                    <TableCell sx={{ fontWeight: 'bold' }}>명령어</TableCell>
                    <TableCell align="center" sx={{ fontWeight: 'bold' }}>아두이노 응답</TableCell>
                    <TableCell align="right" sx={{ fontWeight: 'bold' }}>시간</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {data.data.map((row) => (
                    <TableRow hover key={row.id}>
                      <TableCell align="center">{row.id}</TableCell>
                      <TableCell>{getCommandDescription(row.command)}</TableCell>
                      <TableCell align="center">
                        <Chip label={row.response || 'N/A'} size="small" />
                      </TableCell>
                      <TableCell align="right">{dayjs(row.timestamp).format('YY/MM/DD HH:mm')}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
            <Box sx={{ display: 'flex', flexDirection: 'column' }}>
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, px: 2, pt: 1.5, pb: 0.5 }}>
                <Typography
                  variant="body2"
                  sx={{
                    color: "text.secondary",
                    whiteSpace: 'nowrap'
                  }}>
                  날짜/시간으로 이동:
                </Typography>
                <DateTimePicker
                  value={seekDate}
                  onChange={setSeekDate}
                  slotProps={{ textField: { size: 'small' } }}
                />
                <Button
                  variant="outlined"
                  size="small"
                  onClick={handleSeekPage}
                  disabled={!seekDate || isSeekPending}
                  sx={{ whiteSpace: 'nowrap' }}
                >
                  {isSeekPending ? <CircularProgress size={16} color="inherit" /> : '이동'}
                </Button>
              </Box>
              <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, pl: 2 }}>
                  <Typography variant="body2" sx={{
                    color: "text.secondary"
                  }}>
                    몇 페이지로 이동:
                  </Typography>
                  <TextField
                    size="small"
                    type="number"
                    value={goToInput}
                    onChange={(e) => setGoToInput(e.target.value)}
                    onKeyDown={handleGoToPage}
                    placeholder={`1-${totalPages}`}
                    sx={{ width: 80 }}
                    slotProps={{
                      htmlInput: { min: 1, max: totalPages }
                    }}
                  />
                </Box>
                <TablePagination
                  rowsPerPageOptions={[5, 10, 25]}
                  component="div"
                  count={data.total || 0}
                  rowsPerPage={rowsPerPage}
                  page={page}
                  onPageChange={handleChangePage}
                  onRowsPerPageChange={handleChangeRowsPerPage}
                  labelRowsPerPage="페이지 당 행:"
                  labelDisplayedRows={({ from, to, count }) => `${count}개 중 ${from}-${to}`}
                />
              </Box>
            </Box>
          </>
        )}
      </Paper>
    </Box>
  );
}
