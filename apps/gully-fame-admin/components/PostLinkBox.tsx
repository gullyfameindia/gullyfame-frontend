import { linkHost, type PostLink } from '@/lib/postLink';

/** The link button of a post: what it says and which website it opens. */
export default function PostLinkBox({ link }: { link?: PostLink | null }) {
  if (!link) return null;
  return (
    <div>
      <p className="label">Link button</p>
      <p className="break-words text-sm text-gray-800">
        &quot;{link.label}&quot; opens <strong className="break-all text-gray-900">{linkHost(link.url)}</strong>
      </p>
      <a
        href={link.url}
        target="_blank"
        rel="noopener noreferrer"
        className="mt-1 line-clamp-4 break-all text-sm text-blue-400 hover:underline"
      >
        {link.url}
      </a>
      <p className="mt-1 text-xs text-gray-500">This is an outside website. Read the address before you open it.</p>
    </div>
  );
}
