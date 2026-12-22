import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { Alert, Breadcrumbs, DEFAULT_STRINGS, Dialog, Drilldown, StringsProvider } from '../index.js';
import { ko } from './ko.js';

afterEach(cleanup);

describe('@tounsoo/todae/strings/ko', () => {
  it('defines every Strings key and freezes the table', () => {
    expect(Object.isFrozen(ko)).toBe(true);
    expect(Object.keys(ko).sort()).toEqual(Object.keys(DEFAULT_STRINGS).sort());
    for (const key of Object.keys(DEFAULT_STRINGS) as (keyof typeof DEFAULT_STRINGS)[]) {
      expect(typeof ko[key], key).toBe(typeof DEFAULT_STRINGS[key]);
      if (typeof ko[key] === 'string') {
        expect(ko[key].length, key).toBeGreaterThan(0);
      }
    }
  });

  it('formats parameterized Korean strings including Hangul particles and edge cases', () => {
    expect(ko.removeChip('디자인')).toBe('디자인 삭제');
    expect(ko.removeAttachment('report.pdf')).toBe('report.pdf 삭제');
    expect(ko.removeAttachment('')).toBe('삭제');
    expect(ko.moreChips(3)).toBe('3개 더 있음');
    expect(ko.moreChipsPanel(3)).toBe('칩 3개 더 보기');
    expect(ko.characterLimit(100)).toBe('최대 100자');
    expect(ko.charactersLeft(5)).toBe('5자 남음');
    expect(ko.createOption('긴급')).toBe('"긴급" 만들기');
    expect(ko.suggestionCount(0)).toBe('추천 없음');
    expect(ko.suggestionCount(4)).toBe('추천 4개');
    expect(ko.increment('수량')).toBe('수량 증가');
    expect(ko.increment('')).toBe('증가');
    expect(ko.decrement('수량')).toBe('수량 감소');
    expect(ko.decrement('')).toBe('감소');
    expect(ko.sortedAscending('이름')).toBe('이름 오름차순 정렬');
    expect(ko.sortedDescending('이름')).toBe('이름 내림차순 정렬');
    expect(ko.sortCleared('이름')).toBe('이름 정렬 안 됨');
    expect(ko.backTo('메뉴')).toBe('메뉴로 돌아가기');
    expect(ko.backTo('프로필')).toBe('프로필로 돌아가기');
    expect(ko.backTo('설정')).toBe('설정으로 돌아가기');
    expect(ko.backTo('Settings')).toBe('Settings(으)로 돌아가기');
    expect(ko.tooShort(4)).toBe('4자 이상 입력하세요');
    expect(ko.tooLong(20)).toBe('20자 이하로 입력하세요');
    expect(ko.rangeUnderflow('10')).toBe('10 이상이어야 합니다');
    expect(ko.rangeOverflow('100')).toBe('100 이하여야 합니다');
    expect(ko.dateRangeUnderflow('2026-01-01')).toBe('2026-01-01 이후여야 합니다');
    expect(ko.dateRangeOverflow('2026-12-31')).toBe('2026-12-31 이전이어야 합니다');
    expect(ko.formErrors(2)).toBe('수정할 항목 2개');
  });

  it('localizes components through StringsProvider and allows nested overrides', () => {
    render(
      <StringsProvider strings={ko}>
        <Breadcrumbs.Root />
        <Alert.Root>
          <Alert.Close>×</Alert.Close>
        </Alert.Root>
        <StringsProvider strings={{ close: '취소' }}>
          <Dialog.Root open onOpenChange={() => undefined} aria-label="알림">
            <Dialog.Close>×</Dialog.Close>
          </Dialog.Root>
        </StringsProvider>
        <Drilldown.Root defaultValue={['root', 'child']}>
          <Drilldown.Viewport>
            <Drilldown.View value="root" label="설정">
              root
            </Drilldown.View>
            <Drilldown.View value="child" label="보안">
              <Drilldown.Back />
            </Drilldown.View>
          </Drilldown.Viewport>
        </Drilldown.Root>
      </StringsProvider>,
    );

    expect(screen.getByRole('navigation', { name: '이동 경로' })).toBeTruthy();
    expect(screen.getByRole('button', { name: '닫기' })).toBeTruthy();
    expect(screen.getByRole('button', { name: '취소', hidden: true })).toBeTruthy();
    expect(screen.getByRole('button', { name: '설정으로 돌아가기' })).toBeTruthy();
  });
});
