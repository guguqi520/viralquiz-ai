"""Offline HTTP fixtures for source-body extraction and paragraph rotation."""
import unittest
from unittest.mock import Mock, patch
import urllib.request

import source_text


def paragraph(number, subject='source'):
    return (f'Paragraph {number} about {subject}. '
            f'This complete passage explains a distinct educational observation numbered {number}, '
            'with its own context and a full concluding sentence. ' * 3).strip()


class Response:
    def __init__(self, html, url='https://example.test/article', content_type='text/html; charset=utf-8'):
        self.data = html.encode() if isinstance(html, str) else html
        self.headers = {'Content-Type': content_type}
        self.url = url
        self.limits = []

    def __enter__(self):
        return self

    def __exit__(self, *args):
        return False

    def read(self, limit):
        self.limits.append(limit)
        return self.data[:limit]

    def geturl(self):
        return self.url


class SourceTextTests(unittest.TestCase):
    def extract(self, html, **kwargs):
        response = Response(html, kwargs.pop('final_url', 'https://example.test/article'), kwargs.pop('content_type', 'text/html'))
        opener = Mock()
        opener.open.return_value = response
        with patch.object(source_text.urllib.request, 'build_opener', return_value=opener):
            result = source_text.source_excerpt('https://example.test/article', **kwargs)
        opener.open.assert_called_once()
        self.assertEqual(opener.open.call_args.kwargs['timeout'], 8)
        self.assertTrue(all(limit <= 400_000 for limit in response.limits))
        return result

    def test_main_body_wins_and_navigation_header_footer_and_forms_are_ignored(self):
        good = paragraph(1, 'BODY FACTS')
        html = ('<body><header>' + paragraph(8, 'HEADER') + '</header><nav>' + paragraph(9, 'NAVIGATION') + '</nav>'
                '<article><p>' + paragraph(5, 'OTHER ARTICLE') + '</p></article>'
                '<main><h1>Source title</h1><p>' + good + '</p><form>' + paragraph(3, 'FORM') + '</form>'
                '<script>badScript()</script><style>badStyle</style></main><footer>' + paragraph(7, 'FOOTER') + '</footer></body>')
        result = self.extract(html)
        self.assertIn(good, result)
        for excluded in ['HEADER', 'NAVIGATION', 'OTHER ARTICLE', 'FORM', 'badScript', 'badStyle', 'FOOTER']:
            self.assertNotIn(excluded, result)

    def test_article_fallback_and_role_main_are_supported(self):
        expected = paragraph(2, 'ARTICLE FACT')
        for markup in ['<article><p>{}</p></article>', '<div role="main"><p>{}</p></div>']:
            with self.subTest(markup=markup):
                self.assertIn(expected, self.extract(markup.format(expected)))

    def test_navigation_only_page_has_no_excerpt(self):
        html = '<header>' + paragraph(1) + '</header><nav>' + paragraph(2) + '</nav><footer>' + paragraph(3) + '</footer>'
        self.assertIsNone(self.extract(html))

    def test_collapsed_body_answers_remain_but_hidden_layout_and_navigation_do_not(self):
        expected = paragraph(2, 'COLLAPSED ANSWER')
        html = ('<div hidden>' + paragraph(4, 'HIDDEN LAYOUT') + '</div><main><details>'
                '<summary>How does the system work?</summary><div hidden aria-hidden="true"><p>'
                + expected + '</p></div></details><nav aria-hidden="true">'
                + paragraph(5, 'HIDDEN NAVIGATION') + '</nav></main>')
        result = self.extract(html)
        self.assertIn(expected, result)
        self.assertNotIn('HIDDEN LAYOUT', result)
        self.assertNotIn('HIDDEN NAVIGATION', result)

    def test_plain_body_fallback_keeps_inline_wording_and_entities(self):
        expected = paragraph(4, 'ordinary content')
        html = '<body><p>' + expected.replace('ordinary content', '<strong>ordinary</strong> content') + ' A &amp; B.</p></body>'
        result = self.extract(html)
        self.assertIn(expected + ' A & B.', result)

    def test_short_list_items_remain_with_their_introduction(self):
        introduction = paragraph(4, 'timing of contraceptive methods') + ' Methods used for several years include:'
        items = ['contraceptive implant', 'intrauterine system (IUS)', 'intrauterine device (IUD)']
        html = '<main><h1>Methods</h1><p>' + introduction + '</p><ul>' + ''.join('<li>' + item + '</li>' for item in items) + '</ul></main>'
        result = self.extract(html, date='2026-12-06')
        self.assertIn(introduction + '\n\n' + '\n\n'.join(items), result)

    def test_dates_rotate_complete_original_paragraphs_in_source_order(self):
        paragraphs = [paragraph(i, f'FACT-{i}') for i in range(24)]
        html = '<main><h1>Article</h1>' + ''.join('<p>' + text + '</p>' for text in paragraphs) + '</main>'
        first = self.extract(html, date='2026-12-06')
        second = self.extract(html, date='2026-12-07')
        self.assertNotEqual(first, second)
        for excerpt in [first, second]:
            self.assertLessEqual(len(excerpt), 5500)
            blocks = [p for p in excerpt.split('\n\n') if p != 'Article']
            self.assertTrue(all(block in paragraphs for block in blocks))
            indices = [paragraphs.index(block) for block in blocks]
            self.assertEqual(indices, list(range(indices[0], indices[-1] + 1)))

    def test_previously_used_passages_are_deprioritised(self):
        old = [paragraph(i, 'PREVIOUSLY USED') for i in range(12)]
        fresh = [(f'Fresh fact {i}. Unique material concerning botanical roots, nebula measurements, '
                  f'and numeral {i} appears in this independent section. ' * 4).strip() for i in range(12)]
        html = '<main>' + ''.join('<p>' + text + '</p>' for text in old + fresh) + '</main>'
        result = self.extract(html, date='2026-12-06', avoid=old)
        self.assertIn('Fresh fact', result)
        self.assertNotIn('PREVIOUSLY USED', result)

    def test_cross_host_final_response_and_non_html_are_rejected(self):
        html = '<main><p>' + paragraph(1) + '</p></main>'
        self.assertIsNone(self.extract(html, final_url='https://other.test/article'))
        self.assertIsNone(self.extract(html, content_type='application/json'))

    def test_redirect_guard_rejects_other_hosts_and_http_before_following(self):
        guard = source_text._SameHostRedirect('example.test')
        request = urllib.request.Request('https://example.test/article')
        for url in ['https://other.test/article', 'http://example.test/article']:
            with self.subTest(url=url), self.assertRaises(ValueError):
                guard.redirect_request(request, None, 302, 'Found', {}, url)
        same = guard.redirect_request(request, None, 302, 'Found', {}, 'https://example.test/new')
        self.assertEqual(same.full_url, 'https://example.test/new')

    def test_byte_limit_drops_unfinished_tail_paragraph(self):
        complete = paragraph(1, 'COMPLETE')
        html = '<main><p>' + complete + '</p><p>UNFINISHED ' + 'x' * 410_000
        result = self.extract(html)
        self.assertIn(complete, result)
        self.assertNotIn('UNFINISHED', result)

    def test_invalid_initial_url_and_network_failure_return_none(self):
        with patch.object(source_text.urllib.request, 'build_opener') as build:
            self.assertIsNone(source_text.source_excerpt('http://example.test/page'))
            build.assert_not_called()
            build.return_value.open.side_effect = TimeoutError('offline fixture')
            self.assertIsNone(source_text.source_excerpt('https://example.test/page'))
            build.return_value.open.side_effect = source_text.http.client.IncompleteRead(b'partial')
            self.assertIsNone(source_text.source_excerpt('https://example.test/page'))


if __name__ == '__main__':
    unittest.main()
