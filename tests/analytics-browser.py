from pathlib import Path
from playwright.sync_api import sync_playwright
import subprocess, sys, os
root=Path(__file__).resolve().parents[1]
subprocess.run([sys.executable,str(root/'tests/build-analytics-preview.py')],check=True)
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'),args=['--no-sandbox'])
    page=browser.new_page(viewport={'width':1440,'height':1000},timezone_id='Europe/Stockholm')
    errors=[]
    page.on('pageerror',lambda e: errors.append(str(e)))
    page.route('http**',lambda route: route.abort())
    page.goto((root/'tests/analytics-preview.html').as_uri())
    page.wait_for_selector('#analytics-chart svg')
    assert page.locator('#analytics-chart svg').get_attribute('aria-label')=='Betalda ordrar, Publicerade inlägg'
    assert page.locator('#analytics-views-note').is_hidden()
    assert page.locator('#analytics-posts-list .analytics-post-row').count()==4
    page.locator('input[value=views]').check()
    assert page.locator('#analytics-views-note').is_visible()
    assert page.locator('#analytics-chart svg').get_attribute('aria-label').endswith('Visningar (ackumulerade)')
    assert '3/4 inlägg med visningsdata' in page.locator('#analytics-chart').inner_text()
    assert '0 visningar' in page.locator('#analytics-posts-list').inner_text()
    assert 'Visningar: saknas' in page.locator('#analytics-posts-list').inner_text()
    page.select_option('#analytics-channel','tiktok')
    assert page.locator('#analytics-posts-list .analytics-post-row').count()==2
    assert '2/2 inlägg med visningsdata' in page.locator('#analytics-chart').inner_text()
    assert page.locator('[data-metric=orders]').count()>0
    page.locator('input[value=units]').check()
    page.locator('input[value=sales]').check()
    assert page.locator('[data-metric=sales]').count()>0
    assert page.locator('[data-metric=units]').count()>0
    page.select_option('#analytics-channel','all')
    page.select_option('#analytics-period','90')
    page.wait_for_function("!document.getElementById('analytics-chart-filters').disabled")
    assert page.locator('#analytics-posts-list .analytics-post-row').count()==5
    page.select_option('#analytics-period','365')
    page.wait_for_function("!document.getElementById('analytics-chart-filters').disabled")
    assert page.locator('[data-metric=orders]').count()>0
    for checkbox in page.locator('#analytics-chart-filters input[type=checkbox]').all(): checkbox.uncheck()
    assert 'Välj minst ett mätvärde' in page.locator('#analytics-chart').inner_text()
    assert page.locator('#analytics-views-note').is_hidden()
    page.locator('input[value=orders]').check()
    page.locator('input[value=views]').check()
    page.select_option('#analytics-period','30')
    page.wait_for_function("!document.getElementById('analytics-chart-filters').disabled")
    page.screenshot(path='/tmp/spinroll-desktop.png',full_page=True)
    page.set_viewport_size({'width':390,'height':844})
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth'), 'mobile page overflow'
    page.screenshot(path='/tmp/spinroll-mobile.png',full_page=True)
    assert not errors, errors
    browser.close()
print('PASS: actual analytics UI, 5 metrics, channel/period filters, unknown and zero, no metrics, desktop/mobile, offline.')
