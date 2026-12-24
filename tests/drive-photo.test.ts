import { describe, expect, it } from 'vitest';
import { isPhotoAddress, photoAddress } from '@/lib/drive-photo';

const ID = '19Fx6pTBdS-ZkoucTCId2QZ0zVgmvOCom';
const PICTURE = `https://lh3.googleusercontent.com/d/${ID}=w1000`;

describe('photos from Google Drive', () => {
  it.each([
    `https://drive.google.com/file/d/${ID}/view?usp=sharing`,
    `  https://drive.google.com/file/d/${ID}/view?usp=drive_link\n`,
    `https://drive.google.com/file/u/1/d/${ID}/view`,
    `https://drive.google.com/open?id=${ID}&usp=drive_copy`,
    `https://drive.google.com/uc?export=view&id=${ID}`,
    `https://drive.google.com/thumbnail?id=${ID}&sz=w400`,
    `drive.google.com/file/d/${ID}`,
    PICTURE,
  ])('finds the picture behind %s', (link) => {
    expect(photoAddress(link)).toBe(PICTURE);
    expect(isPhotoAddress(photoAddress(link))).toBe(true);
  });

  it('keeps the shop’s own pictures', () => {
    expect(photoAddress(' /images/products/a.svg ')).toBe('/images/products/a.svg');
    expect(isPhotoAddress('/images/products/a.svg')).toBe(true);
  });

  it.each([
    '',
    `https://drive.google.com/drive/folders/${ID}`,
    `https://evil.example/?next=https://drive.google.com/file/d/${ID}/view`,
    `https://drive.google.com.evil.example/file/d/${ID}/view`,
    '//evil.example/a.jpg',
    '/\\evil.example/a.jpg',
    '/a.jpg"><script>',
    'javascript:alert(1)',
  ])('refuses %s', (link) => {
    expect(isPhotoAddress(photoAddress(link))).toBe(false);
  });
});
