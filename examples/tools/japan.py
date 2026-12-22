"""The Japanese example: a design-build contractor's own plan for a private logistics warehouse in Tokyo.

The contractor's design departments and its site team are the main authors; a steel fabricator and a building services
subcontractor take over their part for construction. Every person and company is invented.
"""
import profiles

HOLIDAYS = ((4, 29, 5, 5), (8, 11, 8, 16), (12, 29, 12, 31), (1, 1, 1, 3))   # Golden Week, Obon, year end


def t(ja, en, fr):
    return profiles.t3('ja', en, fr, ja)


def person(ja, latin, role, firm, skill, pct, yrs, proof, avg, peak, n):
    a, b = latin.split()
    return {'name': t(ja, latin, latin), 'role': role, 'firm': firm, 'skill': skill, 'pct': pct, 'yrs': yrs, 'yrsTool': max(3, yrs - 3),
            'pc': {'type': 'ws', 'ghz': 3.6, 'cores': 16, 'ram': 64, 'gpu': t('ワークステーション用GPU', 'Workstation graphics card', 'Carte graphique de station de travail'), 'vram': 16, 'sw': 'Revit, Navisworks'},
            'proof': proof, 'email': f'{a[0].lower()}.{b.lower()}@example.com', 'phone': f'03-5555-01{n:02d}',
            'test': 'pass', 'sample': 'good', 'refs': 'sat', 'cv': True, 'otAvg': avg, 'otPeak': peak, 'otMonths': 2}


def firms(old):
    rows = [
        ('設計施工者 建築設計部（意匠）', 'Design-builder, architecture department', 'Concepteur-constructeur, service d’architecture', 'ARCH',
         '意匠設計、設計統括、BIM統括', 'Architecture, design lead, BIM management', 'Architecture, direction de la conception, gestion BIM', 'revit'),
        ('設計施工者 構造設計部', 'Design-builder, structural department', 'Concepteur-constructeur, service de structure', 'STRUCT',
         '構造設計、構造計算', 'Structural design and calculations', 'Conception et calculs de structure', 'revit'),
        ('設計施工者 設備設計部', 'Design-builder, building services department', 'Concepteur-constructeur, service des systèmes du bâtiment', 'MEP',
         '空調、衛生、電気、防災設備の設計', 'HVAC, plumbing, electrical and fire protection design', 'Conception CVCA, plomberie, électricité et protection incendie', 'revit'),
        ('設計施工者 土木・外構設計部', 'Design-builder, civil and site department', 'Concepteur-constructeur, service de génie civil et d’aménagement', 'CIVIL',
         '造成、外構、雨水排水、トラックヤード', 'Grading, site works, storm drainage, truck yard', 'Nivellement, aménagement, drainage pluvial, cour à camions', 'civil3d'),
        ('設計施工者 施工部門（作業所）', 'Design-builder, site team', 'Concepteur-constructeur, équipe de chantier', 'CON',
         '施工計画、施工図調整、積算、出来形と竣工記録', 'Construction planning, shop drawing coordination, estimating, as-built records', 'Planification du chantier, coordination des dessins d’atelier, estimation, relevés tel que construit', 'revit'),
        ('鉄骨ファブリケーター（協力会社）', 'Steel fabricator (trade partner)', 'Fabricant de charpente d’acier (sous-traitant)', 'STEEL',
         '鉄骨製作図、製作、建方', 'Steel shop drawings, fabrication, erection', 'Dessins d’atelier, fabrication et montage de la charpente', 'tekla'),
        ('設備サブコン（協力会社）', 'Building services subcontractor (trade partner)', 'Sous-traitant en systèmes du bâtiment', 'SUBCON',
         '設備施工図、製作、据付、試運転', 'Services shop drawings, fabrication, installation, start-up', 'Dessins d’atelier, fabrication, installation et mise en route des systèmes', 'rebro')]
    out = []
    for i, (ja, en, fr, code, dja, den, dfr, auth) in enumerate(rows):
        f = dict(old)
        f.update(role=t(ja, en, fr), name=t(ja + '（例）', en + ' (example)', fr + ' (exemple)'), disc=t(dja, den, dfr), code=code, auth=auth,
                 stations=(8, 5, 6, 3, 6, 2, 3)[i], cpu=t('16コア、2025', '16 cores, 2025', '16 cœurs, 2025'), ram=64,
                 gpu=t('ワークステーション用GPU、16 GB', 'Workstation graphics card, 16 GB', 'Carte graphique de station de travail, 16 Go'),
                 tested=True, ai='none', aiUses={}, access='read', conn='', host='local', checker='')
        out.append(f)
    return out


def build(P, rec, ud):
    P['project'].update(name='例：東京都内の物流倉庫（設計施工一貫）', owner='民間発注者（物流事業者、例）', asset='industrialb', deliv='db', size='large', current='prelim',
                        renovation=False, interfaces=False, juris='private', view='db')
    P['records'] = [rec('survey', 'civil', 'all', '2026', rel='good', madeBy='surveyor', err='2', parts='敷地測量（JGD2011、基準点は公共基準点に接続）'),
                    rec('pdf', 'civil', 'all', '2026', rel='good', madeBy='designer', parts='地盤調査報告書（ボーリング6本）')]
    P['firms'] = F = firms(P['firms'][0])

    logi = lambda n, ja, en, fr: t(f'物流倉庫{n}件の{ja}', f'{en}, {n} logistics warehouses', f'{fr}, {n} entrepôts logistiques')
    rows = [
        ('田中 彩', 'Aya Tanaka', 'bimm', 0, 'senior', 60, 12, logi(4, 'BIMマネジメント', 'BIM management', 'Gestion BIM'), 28, 55),
        ('山本 純', 'Jun Yamamoto', 'coord', 0, 'inter', 70, 7, logi(3, 'BIM調整', 'BIM coordination', 'Coordination BIM'), 26, 50),
        ('高橋 由美', 'Yumi Takahashi', 'mod', 0, 'inter', 100, 6, logi(3, '意匠モデル作成', 'Architectural modelling', 'Modélisation en architecture'), 24, 48),
        ('伊藤 健', 'Ken Ito', 'mod', 0, 'inter', 100, 4, logi(2, '意匠モデル作成', 'Architectural modelling', 'Modélisation en architecture'), 24, 48),
        ('石井 千尋', 'Chihiro Ishii', 'viz', 0, 'inter', 20, 6, logi(3, 'レビュー資料とVR', 'Review material and VR', 'Matériel de revue et RV'), 15, 30),
        ('中村 真司', 'Shinji Nakamura', 'coord', 1, 'senior', 50, 11, logi(4, '構造BIM調整', 'Structural BIM coordination', 'Coordination BIM en structure'), 26, 52),
        ('小林 直人', 'Naoto Kobayashi', 'mod', 1, 'inter', 100, 6, logi(3, '構造モデル作成', 'Structural modelling', 'Modélisation en structure'), 24, 48),
        ('加藤 美咲', 'Misaki Kato', 'coord', 2, 'inter', 60, 8, logi(3, '設備BIM調整', 'Services BIM coordination', 'Coordination BIM des systèmes'), 26, 52),
        ('松本 涼', 'Ryo Matsumoto', 'mod', 2, 'senior', 100, 10, logi(5, '設備モデル作成', 'Services modelling', 'Modélisation des systèmes'), 24, 48),
        ('渡辺 拓', 'Taku Watanabe', 'mod', 2, 'inter', 100, 5, logi(2, '設備モデル作成', 'Services modelling', 'Modélisation des systèmes'), 24, 48),
        ('斎藤 隆', 'Takashi Saito', 'coord', 3, 'inter', 40, 9, logi(3, '造成・外構の調整', 'Site and grading coordination', 'Coordination du site et du nivellement'), 20, 40),
        ('村上 遥', 'Haruka Murakami', 'mod', 3, 'inter', 60, 5, logi(2, '外構モデル作成', 'Site modelling', 'Modélisation du site'), 20, 40),
        ('木村 浩', 'Hiroshi Kimura', 'bimm', 4, 'senior', 40, 13, logi(4, '施工BIM管理', 'Construction BIM management', 'Gestion BIM de chantier'), 29, 58),
        ('清水 香織', 'Kaori Shimizu', 'coord', 4, 'inter', 80, 7, logi(3, '施工BIM調整', 'Construction BIM coordination', 'Coordination BIM de chantier'), 29, 58),
        ('森 大輔', 'Daisuke Mori', 'sched', 4, 'inter', 40, 8, logi(3, '4D施工計画', '4D construction planning', 'Planification 4D du chantier'), 27, 52),
        ('藤井 玲子', 'Reiko Fujii', 'est', 4, 'senior', 50, 14, logi(6, 'モデルからの積算', 'Estimates from the model', 'Estimations tirées de la maquette'), 22, 45),
        ('原田 翼', 'Tsubasa Harada', 'fm', 4, 'inter', 25, 6, logi(2, '資産データ整備', 'Asset data', 'Données d’actifs'), 15, 30),
        ('鈴木 翔', 'Sho Suzuki', 'mod', 5, 'inter', 60, 8, logi(4, '鉄骨製作モデル作成', 'Steel fabrication modelling', 'Modélisation de fabrication de la charpente'), 28, 55),
        ('岡本 亮', 'Ryo Okamoto', 'mod', 6, 'inter', 60, 7, logi(3, '設備施工図モデル作成（Rebro）', 'Services shop drawing modelling (Rebro)', 'Modélisation d’atelier des systèmes (Rebro)'), 28, 55)]
    P['people'] = [person(*r, n + 1) for n, r in enumerate(rows)]
    for i, f in enumerate(F):
        lead = next(p for p in P['people'] if p['firm'] == i)
        f.update(contact=lead['name'], email=lead['email'], phone=lead['phone'])

    # Design: the contractor's own departments. Construction: the site team, and the two trade partners for steel and services.
    P['resp'] = {'arch': {'des': '0', 'con': '4'}, 'str': {'des': '1', 'con': '5'}, 'civil': {'des': '3', 'con': '4'}}
    P['resp'].update({d: {'des': '2', 'con': '6'} for d in ('mech', 'plumb', 'fire', 'elec')})
    # The site team pours the concrete; only the steel frame is the fabricator's.
    P['mea'] = {k: {'by': {'constr': '4', 'ops': '4'}} for k in ('str.0', 'str.2', 'str.4')}
    P['raci'] = {'bep': 'dbr', 'fed': 'dbr', 'qc': 'disc', 'cde': 'dbr', 'lod': 'dbr', 'asset': 'dbr', 'asb': 'dbr', 'accept': 'owner'}
    P['hand'] = {k: True for k in ('early', 'cost', 'reuse', 'issues', 'onecde', 'handoff')}

    O = P['owner']
    O['lead'] = {'name': t('佐藤 恵', 'Megumi Sato', 'Megumi Sato'), 'org': t('発注者 施設企画部（例）', 'Owner, facilities planning (example)', 'Donneur d’ouvrage, planification immobilière (exemple)'),
                 'email': 'm.sato@example.com', 'phone': '03-5555-0151', 'yrs': 5, 'cert': False, 'pc': 'ws', 'vr': True}
    O['ops'] = {'name': t('吉田 学', 'Manabu Yoshida', 'Manabu Yoshida'), 'org': t('発注者 倉庫運営部（例）', 'Owner, warehouse operations (example)', 'Donneur d’ouvrage, exploitation des entrepôts (exemple)'), 'email': 'm.yoshida@example.com'}
    O['cap'] = {'have': 12}
    O['goals'] = {'cost': True, 'change': True, 'speed': True, 'handover': True}
    O['provides'].update(decider=True, surveys=True)
    O['design'] = {'options': 2, 'hours': 200, 'rate': 12000, 'show': 'biweekly'}
    O['air'] = {'classes': {'mech': True, 'elec': True, 'fire': True, 'vert': True, 'doors': True}, 'set': 'owner', 'who': 'contractor',
                'system': t('発注者の施設管理システム（例）', 'Owner’s maintenance system (example)', 'Système d’entretien du donneur d’ouvrage (exemple)')}

    P['comm'].update(channel='teams', shared=True, ownerIn=True, logged=True, respH=24, cadence='weekly', issues='bcf', cde='contractor', cdeName='設計施工者の共通データ環境（クラウド、例）',
                     keep=True, projAcct=True, kpNotice=10, kpOverlap=10, kpApprove=True, kpEqual=True, kpNote=True, holPause=True, absDays=15, absCover=True)
    ny, gw, ob = t('年末年始', 'Year-end and New Year holidays', 'Congés de fin d’année et du Nouvel An'), t('ゴールデンウィーク', 'Golden Week', 'Golden Week'), t('お盆', 'Obon', 'Obon')
    P['comm']['hol'] = [dict(n=n, f=a, t=b) for n, a, b in (
        (ny, '2026-12-29', '2027-01-03'), (gw, '2027-04-29', '2027-05-05'), (ob, '2027-08-11', '2027-08-16'), (ny, '2027-12-29', '2028-01-03'),
        (gw, '2028-04-29', '2028-05-05'), (ob, '2028-08-11', '2028-08-16'), (ny, '2028-12-29', '2029-01-03'))]
    P['practices'] = {k: True for k in ('least', 'harness', 'approval', 'log', 'creds', 'untrusted', 'rollback', 'sensitive')}
    P['kpiA'] = {'base': 'past', 'rev': 6, 'ind': {k: True for k in ('co', 'rfi', 'slip', 'field', 'asset', 'fill', 'owner')}}
    P['sw'] = {'app': 'both', 'req': {k: True for k in ('collab', 'native', 'd2', 'params', 'viewer', 'ifc')}}

    P['info'].update(crs='jgd', datum='JGD2011 平面直角座標系 第IX系、標高は東京湾平均海面（T.P.）', bldgId='TKY-DC-03', bldgReg='発注者の物流拠点台帳', siteId='東京都内の地番（例）',
                     terIn='基盤地図情報（国土地理院）による敷地周辺の地形データ', terBy='contractor', ckroute='sched', ifcWhy={'iface': True, 'archive': True},
                     split=t('意匠、構造、設備、外構をそれぞれ別モデルに分割し、統合モデルで調整', 'Architecture, structure, services and site works each in their own model, combined for coordination',
                             'Architecture, structure, systèmes et aménagement chacun dans sa maquette, réunis dans une maquette fédérée'))
    P['jp'] = {'perm': True, 'data': True, 'mlit': True, 'qs': True, 'ot': True}
    P['cls'] = {'est': {'sys': 'jpcost'}}

    P['award'], P['tender'] = 'qp', {}
    P['contract'].update(fund='capital', fundNote=t('発注者の自己資金による拠点整備予算', 'Owner’s own budget for new logistics sites', 'Budget du donneur d’ouvrage pour ses nouveaux sites logistiques'),
                         hold=0, cont=3, coLimit=3000000, coErr='design', pl=200000000, plAgg=400000000, cureDays=10,
                         form=t('日建連の設計施工契約約款による契約に、本計画のBIM条項を特約として添付（例）', 'Contract on the Nikkenren (Japan Federation of Construction Contractors) design-build general conditions, with this plan’s BIM terms attached as a special agreement (example)',
                                'Contrat fondé sur les conditions générales de conception-construction du Nikkenren (fédération japonaise des entrepreneurs), avec les clauses BIM de ce plan en convention particulière (exemple)'))
    P['contract']['lev'] = {'bepPay': True, 'bepAcc': True, 'licence': True}

    # Ten months of design, sixteen of construction; the building permit file leaves the model at 90 % of the detailed design.
    P['ms'] = profiles.schedule('2026-08-03', 10, 1, 16, close=1, holidays=HOLIDAYS)
    P['msName'] = {'concept': t('基本計画完了', 'Concept design complete', 'Concept terminé'), 'prelim100': t('基本設計完了', 'Basic design complete', 'Conception de base terminée'),
                   'final90': t('確認申請提出（BIM図面審査）', 'Building permit filed (BIM drawing review)', 'Demande de permis déposée (examen des plans BIM)'),
                   'final100': '実施設計完了', 'award': '施工段階への移行', 'cstart': '着工', 'subst': '竣工（完成検査）', 'handover': '引渡し'}

    P['opts'].update({k: True for k in ('coord.rules', 'coord.trades', 'constructability.early', 'sched.monthly', 'prefab.ident', 'prefab.status', 'prefab.codes', 'qto.5d', 'asbuilt.verified')})
    for k, v in P['ud'].items():   # the contractor writes, its BIM department checks; the owner accepts what it receives
        v['by'] = {'lead': 'dbr', 'contractor': 'dbr', 'cons': 'dbr'}.get(v.get('by'), v.get('by'))
        v['chk'] = 'owner' if k in ('handover', 'asbuilt') else 'dbr'
    ud(P, 'program', tool='発注者の要求水準書（庫内レイアウト、荷捌き、トラックバース）をスプレッドシートの室データシートで管理')
    ud(P, 'handover', tool='発注者の施設管理システム用テンプレート（スプレッドシート）')
    ud(P, 'constructability', by='dbr', chk='dbr', due='prelim100', fmts={'fed': True, 'report': True})
    ud(P, 'sched', tool=t('Navisworks TimeLiner', 'Navisworks TimeLiner', 'Navisworks TimeLiner'), by='dbr', chk='dbr', due='cstart', fmts={'fed': True, 'img': True})
    ud(P, 'prefab', by='disc', chk='dbr', due='cstart', fmts={'native': True})
    P['weights'] = {'method': 30, 'team': 25, 'capacity': 25, 'handover': 10, 'interfaces': 5, 'ai': 5}
    P.setdefault('elUse', {}).update({k: True for k in ('structural_member', 'pile', 'elevator', 'comm_security_device', 'structural_column', 'beam', 'footing', 'slab')})
    P['elUse'].update({k: False for k in ('curtain_wall', 'boiler', 'heat_exchanger', 'furniture_casework', 'chiller', 'cooling_tower')})
    profiles.staff(P, 'japon-entrepot')
    return P
