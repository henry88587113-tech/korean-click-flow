import React, { useCallback, useEffect, useState } from "react";
import { Plus, Pencil, Trash2, Play, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { toast } from "@/components/ui/use-toast";
import VideoPostForm from "@/components/admin/VideoPostForm";
import { getCategoryLabelKo } from "@/lib/tvCategories";
import useTvAutoThumbnail from "@/hooks/useTvAutoThumbnail";
import {
  fetchAdminVideos,
  createVideoPost,
  updateVideoPost,
  deleteVideoPost,
  setVideoPublished,
} from "@/services/videoService";

// 말문클릭 TV 관리자 영상 관리 section (/admin/videos → AdminDashboard active="videos").
// - 관리자만 접근 (AdminRoute + manageVideoPost 서버 role 검증)
// - 목록(썸네일/제목/카테고리/공개상태/등록일/정렬순서) + 등록/수정/공개전환/삭제
// - 삭제 시 확인 필수, VideoPost만 삭제 (cascade 없음)

function Thumb({ video }) {
  const { src, handleError } = useTvAutoThumbnail(
    video.custom_thumbnail_url,
    video.youtube_video_id
  );
  return (
    <img
      src={src}
      onError={handleError}
      alt=""
      loading="lazy"
      className="h-12 w-20 rounded-lg border border-slate-100 bg-slate-100 object-cover"
    />
  );
}

export default function VideoManagementSection() {
  const [videos, setVideos] = useState(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [deleting, setDeleting] = useState(null); // 삭제 확인 대상

  const load = useCallback(() => {
    setLoadFailed(false);
    setVideos(null);
    fetchAdminVideos()
      .then(setVideos)
      .catch(() => setLoadFailed(true));
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const openCreate = () => {
    setEditing(null);
    setFormOpen(true);
  };
  const openEdit = (video) => {
    setEditing(video);
    setFormOpen(true);
  };

  const handleSubmit = async (payload) => {
    setSubmitting(true);
    try {
      if (editing?.id) {
        await updateVideoPost(editing.id, payload);
        toast({ description: "저장되었습니다." });
      } else {
        await createVideoPost(payload);
        toast({ description: "저장되었습니다." });
      }
      setFormOpen(false);
      setEditing(null);
      load();
    } catch (err) {
      const code = String(err?.message || "");
      if (code === "invalid_youtube_url") {
        toast({ description: "올바른 YouTube 링크를 입력해 주세요.", variant: "destructive" });
      } else {
        toast({ description: "저장에 실패했습니다. 다시 시도해 주세요.", variant: "destructive" });
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleTogglePublish = async (video) => {
    try {
      await setVideoPublished(video.id, !video.is_published);
      toast({ description: video.is_published ? "비공개로 전환했습니다." : "공개로 전환했습니다." });
      load();
    } catch {
      toast({ description: "전환에 실패했습니다. 다시 시도해 주세요.", variant: "destructive" });
    }
  };

  const handleDelete = async () => {
    const target = deleting;
    if (!target) return;
    setDeleting(null);
    try {
      await deleteVideoPost(target.id);
      toast({ description: "삭제되었습니다." });
      load();
    } catch {
      toast({ description: "삭제에 실패했습니다. 다시 시도해 주세요.", variant: "destructive" });
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-800">말문클릭 TV 영상 관리</h2>
          <p className="mt-0.5 text-sm text-slate-500">
            YouTube 링크를 등록하면 영상 ID와 썸네일이 자동으로 처리됩니다.
          </p>
        </div>
        <Button className="rounded-xl bg-blue-600 text-white hover:bg-blue-700" onClick={openCreate}>
          <Plus className="mr-1.5 h-4 w-4" /> 새 영상 등록
        </Button>
      </div>

      {/* 로딩 */}
      {videos === null && !loadFailed && (
        <div className="flex items-center gap-2 rounded-2xl border border-slate-100 bg-white p-8 text-sm text-slate-500">
          <Loader2 className="h-4 w-4 animate-spin" /> 불러오는 중...
        </div>
      )}

      {/* 에러 */}
      {loadFailed && (
        <div className="flex flex-col items-start gap-3 rounded-2xl border border-slate-100 bg-white p-6">
          <p className="text-sm font-semibold text-slate-600">영상을 불러오지 못했습니다.</p>
          <Button variant="outline" className="rounded-xl" onClick={load}>
            다시 시도
          </Button>
        </div>
      )}

      {/* Empty (관리자) */}
      {videos !== null && !loadFailed && videos.length === 0 && (
        <div className="rounded-2xl border border-slate-100 bg-white p-10 text-center">
          <p className="text-sm text-slate-500">등록된 영상이 없습니다.</p>
          <Button className="mt-4 rounded-xl bg-blue-600 text-white hover:bg-blue-700" onClick={openCreate}>
            첫 영상을 등록해 보세요.
          </Button>
        </div>
      )}

      {/* 목록 */}
      {videos !== null && !loadFailed && videos.length > 0 && (
        <div className="overflow-x-auto rounded-2xl border border-slate-100 bg-white">
          <table className="w-full min-w-[760px] text-left text-sm">
            <thead className="border-b border-slate-100 bg-slate-50 text-xs font-bold text-slate-500">
              <tr>
                <th className="px-4 py-3">썸네일</th>
                <th className="px-4 py-3">제목</th>
                <th className="px-4 py-3">카테고리</th>
                <th className="px-4 py-3">공개상태</th>
                <th className="px-4 py-3">등록일</th>
                <th className="px-4 py-3">정렬순서</th>
                <th className="px-4 py-3 text-right">관리</th>
              </tr>
            </thead>
            <tbody>
              {videos.map((video) => (
                <tr key={video.id} className="border-b border-slate-50 last:border-0">
                  <td className="px-4 py-3">
                    <Thumb video={video} />
                  </td>
                  <td className="max-w-[240px] px-4 py-3">
                    <p className="line-clamp-2 break-keep font-semibold text-slate-700">{video.title}</p>
                    <p className="mt-0.5 truncate font-mono text-[11px] text-slate-400">
                      <Play className="mr-1 inline h-3 w-3" aria-hidden="true" />
                      {video.youtube_video_id}
                    </p>
                  </td>
                  <td className="px-4 py-3 text-slate-600">{getCategoryLabelKo(video.category)}</td>
                  <td className="px-4 py-3">
                    <span
                      className={
                        "rounded-full px-2.5 py-1 text-xs font-bold " +
                        (video.is_published
                          ? "bg-green-50 text-green-700"
                          : "bg-slate-100 text-slate-500")
                      }
                    >
                      {video.is_published ? "공개" : "비공개"}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-slate-500">
                    {(video.published_at || video.created_date || "").slice(0, 10)}
                  </td>
                  <td className="px-4 py-3 text-slate-500">{Number(video.sort_order) || 0}</td>
                  <td className="px-4 py-3">
                    <div className="flex items-center justify-end gap-1.5">
                      <Button
                        variant="outline"
                        size="sm"
                        className="rounded-lg"
                        aria-label={`${video.title} 공개 전환`}
                        onClick={() => handleTogglePublish(video)}
                      >
                        {video.is_published ? "비공개" : "공개"}
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        className="rounded-lg"
                        aria-label={`${video.title} 수정`}
                        onClick={() => openEdit(video)}
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        className="rounded-lg border-red-200 text-red-600 hover:bg-red-50"
                        aria-label={`${video.title} 삭제`}
                        onClick={() => setDeleting(video)}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* 등록/수정 form */}
      <VideoPostForm
        open={formOpen}
        onOpenChange={setFormOpen}
        initialVideo={editing}
        onSubmit={handleSubmit}
        submitting={submitting}
      />

      {/* 삭제 확인 */}
      <AlertDialog open={!!deleting} onOpenChange={(open) => !open && setDeleting(null)}>
        <AlertDialogContent className="rounded-2xl">
          <AlertDialogHeader>
            <AlertDialogTitle>이 영상을 삭제하시겠습니까?</AlertDialogTitle>
            <AlertDialogDescription className="break-keep">
              삭제하면 이 영상은 목록에서 완전히 사라집니다. 이 작업은 되돌릴 수 없습니다.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="rounded-xl">취소</AlertDialogCancel>
            <AlertDialogAction
              className="rounded-xl bg-red-600 text-white hover:bg-red-700"
              onClick={handleDelete}
            >
              삭제
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}