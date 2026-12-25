/** Reports about videos: the buttons must do what they say, and the window must show the right video. */
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';

process.env.NEXT_PUBLIC_API_BASE_URL = 'https://api.gullyfame.com/v1/api';

let answer: unknown;
const sent: { method?: string; path: string; body?: any }[] = [];
(globalThis as any).fetch = async (url: string, init: RequestInit) => {
  sent.push({ method: init.method, path: url.split('/v1/api/')[1], body: init.body && JSON.parse(String(init.body)) });
  return new Response(JSON.stringify({ code: 1, message: 'success', data: answer }));
};
beforeEach(() => {
  sent.length = 0;
});

const { decideReport, getReports, outcomeOf } = await import('../reportsApi.ts');

test('"Remove" removes the video and "Keep" keeps it', async () => {
  // The server's words (backend AdminPanelController.updateReportStatus): RESOLVED removes the video.
  answer = { reelRemoved: true };
  assert.equal((await decideReport('r1', 'remove', '  Selling followers ')).data?.reelRemoved, true);
  answer = { reelRemoved: false };
  await decideReport('r2', 'keep', 'A joke, no harm');
  await decideReport('r3', 'keep', '  ');
  assert.deepEqual(sent, [
    { method: 'PUT', path: 'admin/reports/r1/status', body: { status: 'RESOLVED', resolutionNotes: 'Selling followers' } },
    { method: 'PUT', path: 'admin/reports/r2/status', body: { status: 'REJECTED', resolutionNotes: 'A joke, no harm' } },
    { method: 'PUT', path: 'admin/reports/r3/status', body: { status: 'REJECTED' } },
  ]);
});

test('a report comes with its video', async () => {
  const reel = {
    _id: 'v1',
    video_url: 'https://cdn.example/v.mp4',
    thumbnail_url: 'https://cdn.example/t.jpg',
    caption: 'Cheap followers',
    ctaLink: { label: 'Buy', url: 'https://shop.example' },
    isDeleted: false,
  };
  answer = { reports: [{ id: 'r1', status: 'PENDING', reel, openReportsForReel: 3 }, { id: 'r2', status: 'RESOLVED', reel: null }] };
  const reports = (await getReports()).data!.reports;
  assert.deepEqual(reports[0].video, {
    videoUrl: reel.video_url,
    thumbnailUrl: reel.thumbnail_url,
    caption: 'Cheap followers',
    ctaLink: { label: 'Buy', url: 'https://shop.example' },
    isDeleted: false,
    deleteReason: '',
  });
  assert.equal(reports[0].openReports, 3);
  assert.deepEqual([reports[1].video, reports[1].openReports], [null, 0]);
});

test('says what became of the video', () => {
  const video = { videoUrl: '', thumbnailUrl: '', caption: '', ctaLink: null, isDeleted: false, deleteReason: '' };
  const gone = { ...video, isDeleted: true };
  const note = 'Reel was deleted'; // what the server writes on every report of a video that is gone
  assert.equal(outcomeOf({ status: 'PENDING', video }), '');
  assert.equal(outcomeOf({ status: 'REJECTED', video, resolutionNotes: '' }), 'Video kept.');
  assert.equal(outcomeOf({ status: 'REJECTED', video, resolutionNotes: 'A joke' }), 'Video kept. Note: A joke');
  assert.equal(
    outcomeOf({ status: 'RESOLVED', video: { ...gone, deleteReason: 'Selling followers' }, resolutionNotes: note }),
    'Video removed. Reason: Selling followers'
  );
  assert.equal(outcomeOf({ status: 'RESOLVED', video, resolutionNotes: note }), 'Video removed, and put back later.');
  assert.equal(outcomeOf({ status: 'RESOLVED', video: gone, resolutionNotes: note }), note); // by its creator
  assert.equal(outcomeOf({ status: 'RESOLVED', video: null }), 'Video deleted.');
});
