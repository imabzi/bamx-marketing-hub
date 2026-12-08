import { NextResponse } from 'next/server';
import { logActivity } from '@/lib/activity';
import { statusTransition } from '@/lib/content';
import { db } from '@/lib/db';
import { route, readJson } from '@/lib/http';
import { apiMember } from '@/lib/session';
import { socialPostSchema } from '@/lib/validation';

export const runtime = 'nodejs';

/**
 * Creates a social post as a draft — the image is uploaded next (./[id]/image),
 * and a post can only be published once it has an image.
 */
export const POST = route(async (request) => {
  const member = await apiMember('content.manage');
  const input = socialPostSchema.parse(await readJson(request));
  const { data } = statusTransition('SOCIAL_POST', null, 'DRAFT', null);
  const post = await db.$transaction(async (tx) => {
    const created = await tx.socialPost.create({
      data: { ...input, ...data, workspaceId: member.workspaceId, createdById: member.userId, updatedById: member.userId },
    });
    await logActivity(
      { workspaceId: member.workspaceId, userId: member.userId, action: 'SOCIAL_POST_CREATED', metadata: { title: postLabel(created), socialPostId: created.id } },
      tx,
    );
    return created;
  });
  return NextResponse.json({ post: { id: post.id, status: post.status } }, { status: 201 });
});

function postLabel(post: { title: string | null; caption: string | null; platform: string }) {
  return post.title || post.caption?.slice(0, 60) || `${post.platform.toLowerCase()} post`;
}
