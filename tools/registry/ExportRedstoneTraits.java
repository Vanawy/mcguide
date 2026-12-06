import com.google.gson.Gson;
import com.google.gson.GsonBuilder;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import net.minecraft.SharedConstants;
import net.minecraft.core.BlockPos;
import net.minecraft.core.Direction;
import net.minecraft.core.registries.BuiltInRegistries;
import net.minecraft.server.Bootstrap;
import net.minecraft.world.level.EmptyBlockGetter;
import net.minecraft.world.level.block.Block;
import net.minecraft.world.level.block.TrapDoorBlock;
import net.minecraft.world.level.block.state.BlockState;
import net.minecraft.world.level.block.state.properties.Property;

/** Queries public game predicates. Does not export game source, geometry, or art. */
public class ExportRedstoneTraits {
    static final Direction[] DIRECTIONS = {
        Direction.NORTH, Direction.EAST, Direction.SOUTH, Direction.WEST
    };

    @SuppressWarnings({"rawtypes", "unchecked"})
    static String value(BlockState state, Property property) {
        return property.getName(state.getValue(property));
    }

    static int traits(BlockState state) {
        return traits(state, EmptyBlockGetter.INSTANCE, BlockPos.ZERO);
    }

    static int traits(BlockState state, net.minecraft.world.level.BlockGetter level, BlockPos pos) {
        int bits = state.isRedstoneConductor(level, pos) ? 1 : 0;
        if (state.isFaceSturdy(level, pos, Direction.UP)) bits |= 1 << 1;
        for (int i = 0; i < DIRECTIONS.length; i++) {
            if (state.isFaceSturdy(level, pos, DIRECTIONS[i])) bits |= 1 << (i + 2);
            if (state.shouldRedstoneWireConnectTo(level, pos, DIRECTIONS[i])) bits |= 1 << (i + 6);
        }
        if (state.shouldRedstoneWireConnectTo(level, pos, null)) bits |= 1 << 10;
        if (state.getBlock() instanceof TrapDoorBlock) bits |= 1 << 11;
        return bits;
    }

    public static void main(String[] args) throws Exception {
        SharedConstants.tryDetectVersion();
        Bootstrap.bootStrap();
        Map<String, Object> output = new LinkedHashMap<>();
        int count = 0;
        for (Block block : BuiltInRegistries.BLOCK) {
            List<Map<String, Object>> states = new ArrayList<>();
            for (BlockState state : block.getStateDefinition().getPossibleStates()) {
                Map<String, String> properties = new java.util.TreeMap<>();
                for (Property<?> property : state.getProperties()) {
                    properties.put(property.getName(), value(state, property));
                }
                states.add(Map.of("properties", properties, "mask", traits(state)));
                count++;
            }
            output.put(BuiltInRegistries.BLOCK.getKey(block).toString(), states);
        }
        Gson gson = new GsonBuilder().disableHtmlEscaping().create();
        Files.writeString(Path.of(args[0]), gson.toJson(output));
        Bootstrap.realStdoutPrintln("Exported " + output.size() + " blocks; " + count + " states");
    }
}
