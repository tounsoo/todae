import { Link, type LinkRenderProps, type LinkRootProps } from '@tounsoo/todae/link';
import NextLink from 'next/link';

export function SiteLink(props: Omit<LinkRootProps, 'render'>) {
  return <Link.Root {...props} render={renderSiteLink} />;
}

export function renderSiteLink({ href, ...props }: LinkRenderProps) {
  return href?.startsWith('/') && !href.startsWith('//') ? <NextLink href={href} {...props} /> : <a href={href} {...props} />;
}
