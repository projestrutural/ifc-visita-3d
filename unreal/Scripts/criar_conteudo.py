# Cria os dois materiais e o mapa vazio que o tour usa. Roda dentro do editor do Unreal (o compilar.ps1 chama).
import unreal

PASTA = "/Game/Tour"
mel, eal = unreal.MaterialEditingLibrary, unreal.EditorAssetLibrary
P = unreal.MaterialProperty


def material(nome, vidro):
    caminho = f"{PASTA}/{nome}"
    if eal.does_asset_exist(caminho):
        eal.delete_asset(caminho)
    m = unreal.AssetToolsHelpers.get_asset_tools().create_asset(nome, PASTA, unreal.Material, unreal.MaterialFactoryNew())
    m.set_editor_property("two_sided", True)
    if vidro:
        m.set_editor_property("blend_mode", unreal.BlendMode.BLEND_TRANSLUCENT)

    def no(classe, x, y, **props):
        n = mel.create_material_expression(m, classe, x, y)
        for k, v in props.items():
            n.set_editor_property(k, v)
        return n

    def numero(nome_p, valor, y):
        return no(unreal.MaterialExpressionScalarParameter, -500, y, parameter_name=nome_p, default_value=valor)

    cor = no(unreal.MaterialExpressionVectorParameter, -900, -300, parameter_name="Cor", default_value=unreal.LinearColor(1, 1, 1, 1))
    foto = no(unreal.MaterialExpressionTextureSampleParameter2D, -900, -80, parameter_name="Foto", texture=unreal.load_asset("/Engine/EngineResources/WhiteSquareTexture"))
    pontos = no(unreal.MaterialExpressionVertexColor, -1200, 200)
    branco = no(unreal.MaterialExpressionConstant3Vector, -1200, 100, constant=unreal.LinearColor(1, 1, 1, 1))
    usa = no(unreal.MaterialExpressionScalarParameter, -1200, 380, parameter_name="Pontos", default_value=0.0)
    mistura = no(unreal.MaterialExpressionLinearInterpolate, -900, 200)
    mel.connect_material_expressions(branco, "", mistura, "A")
    mel.connect_material_expressions(pontos, "", mistura, "B")
    mel.connect_material_expressions(usa, "", mistura, "Alpha")
    a, b = no(unreal.MaterialExpressionMultiply, -600, -200), no(unreal.MaterialExpressionMultiply, -350, -150)
    mel.connect_material_expressions(cor, "", a, "A")
    mel.connect_material_expressions(foto, "RGB", a, "B")
    mel.connect_material_expressions(a, "", b, "A")
    mel.connect_material_expressions(mistura, "", b, "B")
    mel.connect_material_property(b, "", P.MP_BASE_COLOR)
    mel.connect_material_property(numero("Aspereza", 0.8, 150), "", P.MP_ROUGHNESS)
    mel.connect_material_property(numero("Metal", 0.0, 260), "", P.MP_METALLIC)
    if vidro:
        mel.connect_material_property(numero("Opacidade", 0.2, 370), "", P.MP_OPACITY)
    mel.recompile_material(m)
    eal.save_asset(caminho)


material("M_Solido", False)
material("M_Vidro", True)
if not eal.does_asset_exist(f"{PASTA}/Inicio"):
    mapa = unreal.EditorLoadingAndSavingUtils.new_blank_map(False)
    unreal.EditorLoadingAndSavingUtils.save_map(mapa, f"{PASTA}/Inicio")
unreal.log("Tour virtual: conteúdo criado")
